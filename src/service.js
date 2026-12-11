// -----------------------------------------------------------------------------
// Phyn service: the account session, the device list and the refresh loop.
//
// Phyn is cloud only: there is no local API on the devices. The service logs
// into the Phyn account, lists the homes and their devices, then reads them
// at the interval of the config (one minute by default, like the Home
// Assistant integration). Each read publishes the changed states, the
// cloud/unreachable badge of every device, and fires the scene triggers:
//   - `alert_received`      : a new Phyn alert (leak, freeze, pressure...)
//   - `connection_changed`  : a device went offline, or came back online
//   - `leak_test_completed` : a leak test ended (ok / warning / leak)
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './config.js';
import {
  blueprintForProduct,
  buildDiscoveredDevices,
  deviceExternalId,
  devicesFromHomes,
  featureKeyOf,
} from './devices/index.js';
import { PhynApi } from './phyn/api.js';
import { PhynAuthError } from './phyn/cognito.js';

const logger = createLogger({ name: 'phyn' });

// Scene trigger keys, as declared in the manifest `scene_triggers` (forever).
export const SCENE_TRIGGERS = {
  ALERT_RECEIVED: 'alert_received',
  CONNECTION_CHANGED: 'connection_changed',
  LEAK_TEST_COMPLETED: 'leak_test_completed',
};

// States re-sent unchanged every 30 minutes, so they stay recently dated.
const HEARTBEAT_MS = 30 * 60 * 1000;
// Leak test history is read every 10 refreshes, and at each one while a test runs.
const HEALTH_TEST_EVERY = 10;
// A command is confirmed by a read a little later (the valve takes a few seconds).
const CONFIRM_DELAY_MS = 20_000;
// Alert ids remembered to fire each alert once.
const MAX_SEEN_ALERTS = 1000;

/** Today in the container's time zone, as the Phyn API wants it: YYYY/MM/DD. */
export function phynDay(date) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}/${two(date.getMonth() + 1)}/${two(date.getDate())}`;
}

export class PhynService {
  /**
   * @param {object} options
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} options.gladys
   * @param {(options: object) => PhynApi} [options.createApi]  injectable for the tests
   * @param {() => number} [options.now]
   */
  constructor({ gladys, createApi = (options) => new PhynApi(options), now = Date.now }) {
    this.gladys = gladys;
    this.createApi = createApi;
    this.now = now;
    // Defaults until Gladys sends the real config (on connection).
    this.config = normalizeConfig();
    this.account = undefined;
    this.api = null;
    this.devices = [];
    this.snapshots = new Map(); // Phyn device id -> last snapshot
    this.seenAlerts = new Set();
    this.alertsSeeded = new Set(); // home ids whose history is known
    this.refreshCount = 0;
    this.lastRefresh = null;
    this.lastError = null;
    this.timer = null;
    this.confirmTimers = new Set();
    this.refreshing = null;
  }

  /** Apply a (new) config: a new account means a new session and a new device list. */
  configure(config) {
    const account = `${config.email}\n${config.password}`;
    const accountChanged = this.account !== account;
    this.account = account;
    this.config = config;
    if (accountChanged) {
      this.api = hasCredentials(config)
        ? this.createApi({ username: config.email, password: config.password })
        : null;
      this.devices = [];
      this.snapshots.clear();
      this.seenAlerts.clear();
      this.alertsSeeded.clear();
      this.refreshCount = 0;
    }
    return accountChanged;
  }

  requireApi() {
    if (!this.api) {
      throw new PhynAuthError('The Phyn e-mail and password are not configured');
    }
    return this.api;
  }

  /** List the Phyn devices of the account (supported products only). */
  async discover() {
    const homes = await this.requireApi().getHomes();
    this.devices = devicesFromHomes(homes);
    logger.info(`${this.devices.length} Phyn device(s) found in ${homes.length} home(s)`);
    return this.devices;
  }

  /** Discovery payload for Gladys. */
  discoveredDevices() {
    return buildDiscoveredDevices(this.gladys, this.devices, this.config);
  }

  /** The Phyn device behind a Gladys device external id. */
  findDevice(externalId) {
    return this.devices.find((info) => deviceExternalId(this.gladys, info) === externalId);
  }

  /** The Phyn device behind a Gladys device external id, or an error. */
  requireDevice(externalId) {
    const info = this.findDevice(externalId);
    if (!info) {
      throw new Error(`Unknown Phyn device: ${externalId}`);
    }
    return info;
  }

  /** Snapshot of the last read of a device (null before the first one). */
  snapshotOf(info) {
    return this.snapshots.get(info.id) ?? null;
  }

  /**
   * Read every device, publish the states, the transports and the scene
   * events. Concurrent calls share the same read.
   */
  refresh() {
    if (!this.refreshing) {
      this.refreshing = this.doRefresh().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  async doRefresh() {
    const api = this.requireApi();
    if (this.devices.length === 0) {
      await this.discover();
    }
    const now = this.now();
    const readHealthTests = this.refreshCount % HEALTH_TEST_EVERY === 0;
    this.refreshCount += 1;

    let activeAlerts = {};
    try {
      activeAlerts = await api.getActiveAlertSummary();
    } catch (err) {
      if (err instanceof PhynAuthError) {
        throw err;
      }
      logger.warn(`Could not read the active alerts: ${err.message}`);
    }

    const states = [];
    const transports = [];
    let failures = 0;
    for (const info of this.devices) {
      const blueprint = blueprintForProduct(info.productCode);
      const previous = this.snapshotOf(info);
      const externalId = deviceExternalId(this.gladys, info);
      let snapshot;
      try {
        snapshot = await blueprint.read(api, info, {
          activeAlerts: activeAlerts[info.id] ?? {},
          day: phynDay(new Date(now)),
          now,
          previous,
          readHealthTests: readHealthTests || Boolean(previous?.leakTestRunning),
        });
      } catch (err) {
        if (err instanceof PhynAuthError) {
          throw err;
        }
        failures += 1;
        logger.warn(`Could not read ${info.name} (${info.id}): ${err.message}`);
        continue;
      }
      // A health test list is not read every time: keep the last one known.
      if (snapshot.latestLeakTest === undefined && previous?.latestLeakTest !== undefined) {
        snapshot.latestLeakTest = previous.latestLeakTest;
      }
      this.snapshots.set(info.id, snapshot);
      states.push(...blueprint.states(this.gladys, info, snapshot, this.config));
      transports.push({
        external_id: externalId,
        transport: snapshot.online ? DEVICE_TRANSPORTS.CLOUD : DEVICE_TRANSPORTS.UNREACHABLE,
      });
      await this.fireDeviceEvents(info, previous, snapshot);
    }

    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    }
    if (transports.length > 0) {
      await this.gladys.publishTransports(transports);
    }
    await this.fireAlertEvents(api);

    this.lastRefresh = now;
    this.lastError =
      failures > 0 && failures === this.devices.length ? 'No Phyn device could be read' : null;
    return { devices: this.devices.length, failures };
  }

  /** `connection_changed` and `leak_test_completed`, on transitions only. */
  async fireDeviceEvents(info, previous, snapshot) {
    const device = deviceExternalId(this.gladys, info);
    if (previous && previous.online !== snapshot.online) {
      await this.publishEvent(SCENE_TRIGGERS.CONNECTION_CHANGED, {
        device,
        device_name: info.name,
        status: snapshot.online ? 'online' : 'offline',
      });
    }
    const before = previous?.latestLeakTest;
    const after = snapshot.latestLeakTest;
    // The first list read only seeds what is known (no replay of the history).
    if (before !== undefined && after && after.id !== before?.id) {
      await this.publishEvent(SCENE_TRIGGERS.LEAK_TEST_COMPLETED, {
        device,
        device_name: info.name,
        result: after.result,
      });
    }
  }

  /** `alert_received`, once per new alert id. */
  async fireAlertEvents(api) {
    const homeIds = [...new Set(this.devices.map((info) => info.homeId))];
    for (const homeId of homeIds) {
      let alerts;
      try {
        alerts = await api.getLatestAlerts(homeId);
      } catch (err) {
        logger.warn(`Could not read the latest alerts: ${err.message}`);
        continue;
      }
      const seeded = this.alertsSeeded.has(homeId);
      // Oldest first, so the scenes see them in order.
      for (const alert of [...alerts].reverse()) {
        const id = alert?.id ?? alert?.alert_id;
        if (id === undefined || id === null || this.seenAlerts.has(String(id))) {
          continue;
        }
        this.rememberAlert(String(id));
        const info = this.devices.find((candidate) => candidate.id === String(alert.device_id));
        if (!seeded || !info) {
          continue; // history at startup, or a device we do not handle
        }
        await this.publishEvent(SCENE_TRIGGERS.ALERT_RECEIVED, {
          device: deviceExternalId(this.gladys, info),
          device_name: info.name,
          alert_type: String(alert.alert_type ?? alert.type ?? ''),
          message: String(alert.message ?? alert.display_message ?? '').slice(0, 1000),
        });
      }
      this.alertsSeeded.add(homeId);
    }
  }

  rememberAlert(id) {
    this.seenAlerts.add(id);
    if (this.seenAlerts.size > MAX_SEEN_ALERTS) {
      // A Set iterates in insertion order: drop the oldest.
      this.seenAlerts.delete(this.seenAlerts.values().next().value);
    }
  }

  async publishEvent(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
    } catch (err) {
      // A refused event (rate limit...) must not stop the refresh.
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  /**
   * Run a Gladys command (`onSetValue`): send it, reflect the new state at
   * once, and confirm it with a read a little later.
   */
  async setValue(device, feature, value) {
    const info = this.requireDevice(device.external_id);
    const blueprint = blueprintForProduct(info.productCode);
    const featureKey = featureKeyOf(device.external_id, feature.external_id);
    const changes = await blueprint.setValue(this.requireApi(), info, featureKey, value);
    this.applyChanges(info, changes);
    await this.gladys.publishState(feature.external_id, Number(value) === 1 ? 1 : 0);
    this.scheduleConfirmation();
  }

  /** Open or close the valve of a device; resolves the requested position. */
  async setValve(externalId, open) {
    const info = this.requireDevice(externalId);
    if (!blueprintForProduct(info.productCode).hasValve) {
      throw new Error(`${info.name} has no shutoff valve`);
    }
    await this.requireApi().setValve(info.id, open);
    this.applyChanges(info, { valveOpen: open });
    const ids = this.gladys.externalIds(blueprintForProduct(info.productCode).key, info.id);
    await this.gladys.publishState(ids.feature('valve'), open ? 1 : 0);
    this.scheduleConfirmation();
    return open;
  }

  /** Turn the away mode of a valve on or off. */
  async setAwayMode(externalId, enabled) {
    const info = this.requireDevice(externalId);
    if (!blueprintForProduct(info.productCode).hasValve) {
      throw new Error(`${info.name} has no away mode`);
    }
    await this.requireApi().setAwayMode(info.id, enabled);
    this.applyChanges(info, { awayMode: enabled });
    const ids = this.gladys.externalIds(blueprintForProduct(info.productCode).key, info.id);
    await this.gladys.publishState(ids.feature('away-mode'), enabled ? 1 : 0);
    this.scheduleConfirmation();
    return enabled;
  }

  /** Start a leak test on a valve. */
  async runLeakTest(externalId, extended = false) {
    const info = this.requireDevice(externalId);
    if (!blueprintForProduct(info.productCode).hasValve) {
      throw new Error(`${info.name} cannot run a leak test`);
    }
    await this.requireApi().runLeakTest(info.id, extended);
    // Read the test list at every refresh until it ends.
    this.applyChanges(info, { leakTestRunning: true });
    this.scheduleConfirmation();
    return true;
  }

  applyChanges(info, changes) {
    const snapshot = this.snapshotOf(info);
    if (snapshot && changes) {
      this.snapshots.set(info.id, { ...snapshot, ...changes });
    }
  }

  scheduleConfirmation() {
    const timer = setTimeout(() => {
      this.confirmTimers.delete(timer);
      this.refresh().catch((err) => logger.warn(`Confirmation read failed: ${err.message}`));
    }, CONFIRM_DELAY_MS);
    timer.unref?.();
    this.confirmTimers.add(timer);
  }

  /** Start the refresh loop (call `stop` first when restarting it). */
  start(onTick) {
    this.stop();
    if (!this.api) {
      return;
    }
    const tick = () =>
      this.refresh()
        .then((result) => onTick?.(null, result))
        .catch((err) => {
          this.lastError = err.message;
          logger.warn(`Phyn refresh failed: ${err.message}`);
          onTick?.(err);
        });
    this.timer = setInterval(tick, this.config.poll_frequency * 1000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const timer of this.confirmTimers) {
      clearTimeout(timer);
    }
    this.confirmTimers.clear();
  }
}
