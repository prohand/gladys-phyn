// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// Each handler receives the RESOLVED fields (scene variables substituted,
// defaults applied, validated by the core; a `"source": "devices"` field is
// the chosen device external_id) and resolves the declared `outputs`.
// Throwing fails this action only: the scene logs it and continues.
//
// None of them fires a scene event itself: a scene bound to that event would
// loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

const VALVE_STATES = { OPEN: 'open', CLOSE: 'close' };

export const SCENE_ACTIONS = {
  // Close (or open) the main water valve, e.g. when a leak sensor of another
  // brand detects water.
  async set_valve(service, { fields }) {
    logger.info(`Scene action set_valve <- ${fields.device} ${fields.state}`);
    if (fields.state !== VALVE_STATES.OPEN && fields.state !== VALVE_STATES.CLOSE) {
      throw new Error(`Unknown valve state: ${fields.state}`);
    }
    const open = await service.setValve(fields.device, fields.state === VALVE_STATES.OPEN);
    return { valve_open: open };
  },

  // Away mode makes Phyn more sensitive to any water use while nobody is home.
  async set_away_mode(service, { fields }) {
    logger.info(`Scene action set_away_mode <- ${fields.device} ${fields.enabled}`);
    const enabled = await service.setAwayMode(fields.device, fields.enabled === true);
    return { away_mode: enabled };
  },

  // A leak test closes the valve for a few minutes and watches the pressure:
  // best run at night, when nobody draws water.
  async run_leak_test(service, { fields }) {
    logger.info(`Scene action run_leak_test <- ${fields.device}`);
    const started = await service.runLeakTest(fields.device, fields.extended === true);
    return { started };
  },

  // Read every Phyn device now instead of waiting for the next refresh.
  async refresh(service) {
    logger.info('Scene action refresh');
    const { devices } = await service.refresh();
    let activeAlerts = 0;
    let leaks = 0;
    for (const info of service.devices) {
      const snapshot = service.snapshotOf(info);
      if (!snapshot) {
        continue;
      }
      activeAlerts += Object.values(snapshot.activeAlerts ?? {}).filter((n) => n > 0).length;
      if (snapshot.leakAlert || snapshot.waterDetected) {
        leaks += 1;
      }
    }
    return { devices, active_alerts: activeAlerts, leaks };
  },
};
