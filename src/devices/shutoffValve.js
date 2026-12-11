// -----------------------------------------------------------------------------
// Device type: PHYN PLUS smart water shutoff (product codes PP1, PP2).
//
// The main Phyn product: a shutoff valve on the main water line that measures
// flow, pressure and temperature, detects leaks and can close itself. In
// Gladys: the valve and two protection settings as controllable switches, the
// measurements as sensors, and the "a leak alert is open" flag as a leak
// sensor.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import {
  convertPressure,
  convertTemperature,
  gallonsToCubicMeters,
  gallonsToLiters,
  gpmToCubicMetersPerHour,
  pressureUnit,
  temperatureUnit,
} from '../units.js';

// Feature keys: part of the external ids, so they are forever.
export const VALVE_FEATURES = {
  VALVE: 'valve',
  AWAY_MODE: 'away-mode',
  AUTO_SHUTOFF: 'auto-shutoff',
  LEAK: 'leak',
  FLOW: 'flow',
  PRESSURE: 'pressure',
  TEMPERATURE: 'temperature',
  CONSUMPTION_TODAY: 'consumption-today',
  CONSUMPTION_TOTAL: 'consumption-total',
};

// Alert types that mean "water is escaping somewhere".
export const LEAK_ALERT_TYPES = ['leak', 'pinhole_leak', 'periodic_leak', 'offline_leak'];

const binarySwitch = (name, externalId) => ({
  name,
  external_id: externalId,
  category: DEVICE_FEATURE_CATEGORIES.SWITCH,
  type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
  min: 0,
  max: 1,
  read_only: false,
  has_feedback: true,
  keep_history: true,
});

const toBinary = (value) => (value === null || value === undefined ? null : value ? 1 : 0);

export const shutoffValve = {
  key: 'shutoff-valve',
  productCodes: ['PP1', 'PP2'],
  model: 'Phyn Plus',
  hasValve: true,

  buildDevice(gladys, info, config) {
    const ids = gladys.externalIds(this.key, info.id);
    return {
      name: info.name,
      external_id: ids.device,
      features: [
        // 1 = open (water flows), 0 = closed.
        binarySwitch('Water valve', ids.feature(VALVE_FEATURES.VALVE)),
        binarySwitch('Away mode', ids.feature(VALVE_FEATURES.AWAY_MODE)),
        binarySwitch('Auto shutoff', ids.feature(VALVE_FEATURES.AUTO_SHUTOFF)),
        {
          name: 'Leak alert',
          external_id: ids.feature(VALVE_FEATURES.LEAK),
          category: DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Flow rate',
          external_id: ids.feature(VALVE_FEATURES.FLOW),
          category: DEVICE_FEATURE_CATEGORIES.WATER_VALVE,
          type: DEVICE_FEATURE_TYPES.WATER_VALVE.FLOW,
          unit: DEVICE_FEATURE_UNITS.CUBIC_METER_PER_HOUR,
          min: 0,
          max: 10,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Water pressure',
          external_id: ids.feature(VALVE_FEATURES.PRESSURE),
          category: DEVICE_FEATURE_CATEGORIES.PRESSURE_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          unit: pressureUnit(config.unit_system),
          min: 0,
          max: config.unit_system === 'imperial' ? 200 : 14,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Water temperature',
          external_id: ids.feature(VALVE_FEATURES.TEMPERATURE),
          category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          unit: temperatureUnit(config.unit_system),
          min: config.unit_system === 'imperial' ? 32 : 0,
          max: config.unit_system === 'imperial' ? 212 : 100,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Water used today',
          external_id: ids.feature(VALVE_FEATURES.CONSUMPTION_TODAY),
          category: DEVICE_FEATURE_CATEGORIES.VOLUME_SENSOR,
          type: DEVICE_FEATURE_TYPES.VOLUME_SENSOR.DECIMAL,
          unit: DEVICE_FEATURE_UNITS.LITER,
          min: 0,
          max: 100000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Water meter',
          external_id: ids.feature(VALVE_FEATURES.CONSUMPTION_TOTAL),
          category: DEVICE_FEATURE_CATEGORIES.VOLUME_SENSOR,
          type: DEVICE_FEATURE_TYPES.VOLUME_SENSOR.DECIMAL,
          unit: DEVICE_FEATURE_UNITS.CUBIC_METER,
          min: 0,
          max: 1000000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  /**
   * Read everything Gladys shows for one valve. `context` carries what the
   * service fetched once for the whole account (active alerts) and the day.
   */
  async read(api, info, { activeAlerts, day, readHealthTests }) {
    const state = (await api.getDeviceState(info.id)) ?? {};
    const [consumption, autoShutoff, preferences] = await Promise.all([
      api.getConsumption(info.id, day).catch(() => null),
      api.getAutoShutoff(info.id).catch(() => null),
      api.getPreferences(info.id).catch(() => []),
    ]);
    const sovStatus = state.sov_status?.v ?? null;
    const snapshot = {
      online: (state.online_status?.v ?? 'online') === 'online',
      valveStatus: sovStatus,
      valveOpen: valveOpenFrom(sovStatus),
      leakTestRunning: sovStatus === 'LeakExp',
      flowGpm: readingOf(state.flow),
      pressurePsi: readingOf(state.pressure),
      temperatureF: readingOf(state.temperature),
      totalGallons: readingOf(state.consumption),
      todayGallons: numberOrNull(consumption?.water_consumption),
      autoShutoff:
        typeof autoShutoff?.auto_shutoff_enable === 'boolean'
          ? autoShutoff.auto_shutoff_enable
          : null,
      awayMode: preferenceOf(preferences, 'leak_sensitivity_away_mode'),
      activeAlerts: activeAlerts ?? {},
      firmware: state.fw_version ?? null,
    };
    snapshot.leakAlert = LEAK_ALERT_TYPES.some((type) => (snapshot.activeAlerts[type] ?? 0) > 0);
    if (readHealthTests) {
      // A failed read leaves `latestLeakTest` undefined: the last known one is
      // kept, and an old test is never mistaken for a new one.
      const tests = await api.getHealthTests(info.id).catch(() => undefined);
      if (tests !== undefined) {
        snapshot.latestLeakTest = latestHealthTest(tests);
      }
    }
    return snapshot;
  },

  /** The Gladys states of a snapshot (unknown values are left out). */
  states(gladys, info, snapshot, config) {
    const ids = gladys.externalIds(this.key, info.id);
    const values = {
      [VALVE_FEATURES.VALVE]: toBinary(snapshot.valveOpen),
      [VALVE_FEATURES.AWAY_MODE]: toBinary(snapshot.awayMode),
      [VALVE_FEATURES.AUTO_SHUTOFF]: toBinary(snapshot.autoShutoff),
      [VALVE_FEATURES.LEAK]: toBinary(snapshot.leakAlert),
      [VALVE_FEATURES.FLOW]: gpmToCubicMetersPerHour(snapshot.flowGpm),
      [VALVE_FEATURES.PRESSURE]: convertPressure(snapshot.pressurePsi, config.unit_system),
      [VALVE_FEATURES.TEMPERATURE]: convertTemperature(snapshot.temperatureF, config.unit_system),
      [VALVE_FEATURES.CONSUMPTION_TODAY]: gallonsToLiters(snapshot.todayGallons),
      [VALVE_FEATURES.CONSUMPTION_TOTAL]: gallonsToCubicMeters(snapshot.totalGallons),
    };
    return Object.entries(values)
      .filter(([, value]) => value !== null)
      .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
  },

  /**
   * Run a Gladys command on a feature. Resolves the snapshot fields it
   * changed, so the service can reflect them before the next read.
   */
  async setValue(api, info, featureKey, value) {
    const on = Number(value) === 1;
    switch (featureKey) {
      case VALVE_FEATURES.VALVE:
        await api.setValve(info.id, on);
        return { valveOpen: on };
      case VALVE_FEATURES.AWAY_MODE:
        await api.setAwayMode(info.id, on);
        return { awayMode: on };
      case VALVE_FEATURES.AUTO_SHUTOFF:
        await api.setAutoShutoff(info.id, on);
        return { autoShutoff: on };
      default:
        throw new Error(`The feature "${featureKey}" cannot be controlled`);
    }
  },
};

// A reading is `{ v }` (live) or `{ mean }` (averaged when the device sleeps).
function readingOf(reading) {
  if (typeof reading === 'number') {
    return reading;
  }
  return numberOrNull(reading?.v ?? reading?.mean);
}

function numberOrNull(value) {
  const number = typeof value === 'string' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? number : null;
}

// "Partial" means the valve is moving: the position is not known yet.
function valveOpenFrom(status) {
  if (status === 'Open') {
    return true;
  }
  if (status === 'Close' || status === 'Closed' || status === 'LeakExp') {
    return false;
  }
  return null;
}

function preferenceOf(preferences, name) {
  const entry = preferences.find((pref) => pref?.name === name);
  if (!entry) {
    return null;
  }
  return entry.value === true || entry.value === 'true';
}

/** The most recent finished leak test: `{ id, endTime, result }`. */
export function latestHealthTest(response) {
  const tests = Array.isArray(response?.data) ? response.data : [];
  let latest = null;
  for (const test of tests) {
    if (test?.end_time && (!latest || test.end_time > latest.end_time)) {
      latest = test;
    }
  }
  if (!latest) {
    return null;
  }
  return {
    id: String(latest.hd_id ?? latest.id ?? latest.end_time),
    endTime: latest.end_time,
    result: latest.is_leak ? 'leak' : latest.is_warn ? 'warning' : 'ok',
  };
}
