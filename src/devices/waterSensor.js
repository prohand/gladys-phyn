// -----------------------------------------------------------------------------
// Device type: PHYN SMART WATER SENSOR (product code PW1).
//
// A battery leak detector placed under a sink or a water heater: water
// presence, air temperature, humidity and battery. Read-only: nothing to
// control. Its readings arrive in batches (the sensor wakes up now and then),
// read from the water statistics history.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { convertTemperature, temperatureUnit } from '../units.js';

// Feature keys: part of the external ids, so they are forever.
export const SENSOR_FEATURES = {
  WATER: 'water',
  TEMPERATURE: 'temperature',
  HUMIDITY: 'humidity',
  BATTERY: 'battery',
};

// Window of the first history read; later reads start at the last reading.
const FIRST_WINDOW_MS = 72 * 3600 * 1000;
const OVERLAP_MS = 3600 * 1000;

export const waterSensor = {
  key: 'water-sensor',
  productCodes: ['PW1'],
  model: 'Phyn Smart Water Sensor',
  hasValve: false,

  buildDevice(gladys, info, config) {
    const ids = gladys.externalIds(this.key, info.id);
    return {
      name: info.name,
      external_id: ids.device,
      features: [
        {
          name: 'Water detected',
          external_id: ids.feature(SENSOR_FEATURES.WATER),
          category: DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Temperature',
          external_id: ids.feature(SENSOR_FEATURES.TEMPERATURE),
          category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          unit: temperatureUnit(config.unit_system),
          min: -40, // the same in °C and °F
          max: config.unit_system === 'imperial' ? 158 : 70,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Humidity',
          external_id: ids.feature(SENSOR_FEATURES.HUMIDITY),
          category: DEVICE_FEATURE_CATEGORIES.HUMIDITY_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Battery',
          external_id: ids.feature(SENSOR_FEATURES.BATTERY),
          category: DEVICE_FEATURE_CATEGORIES.BATTERY,
          type: DEVICE_FEATURE_TYPES.BATTERY.INTEGER,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    };
  },

  async read(api, info, { activeAlerts, now, previous }) {
    const state = (await api.getDeviceState(info.id).catch(() => null)) ?? {};
    const toTs = now;
    const fromTs = previous?.lastReadingMs
      ? previous.lastReadingMs - OVERLAP_MS
      : toTs - FIRST_WINDOW_MS;
    const history = await api.getWaterStatistics(info.id, Math.round(fromTs), Math.round(toTs));

    // Keep the newest entry of the batch; older snapshot values stay when the
    // sensor sent nothing new.
    let latest = null;
    for (const entry of history) {
      if (!latest || (entry?.ts ?? 0) > (latest.ts ?? 0)) {
        latest = entry;
      }
    }
    const alerts = activeAlerts ?? {};
    const temperature = newestReading(latest?.temperature);
    const humidity = newestReading(latest?.humidity);
    const waterFromStats = typeof latest?.alerts?.water === 'boolean' ? latest.alerts.water : null;
    const waterFromAlerts = (alerts.water_detected ?? 0) > 0;

    return {
      online: (state.online_status?.v ?? 'online') === 'online',
      waterDetected: waterFromAlerts || (waterFromStats ?? previous?.waterDetected ?? false),
      temperatureF: temperature?.value ?? previous?.temperatureF ?? null,
      humidity: humidity?.value ?? previous?.humidity ?? null,
      battery: numberOrNull(latest?.battery_level) ?? previous?.battery ?? null,
      lastReadingMs: temperature?.ts ? temperature.ts * 1000 : (previous?.lastReadingMs ?? null),
      activeAlerts: alerts,
    };
  },

  states(gladys, info, snapshot, config) {
    const ids = gladys.externalIds(this.key, info.id);
    const values = {
      [SENSOR_FEATURES.WATER]: snapshot.waterDetected ? 1 : 0,
      [SENSOR_FEATURES.TEMPERATURE]: convertTemperature(snapshot.temperatureF, config.unit_system),
      [SENSOR_FEATURES.HUMIDITY]:
        typeof snapshot.humidity === 'number' ? Math.round(snapshot.humidity * 10) / 10 : null,
      [SENSOR_FEATURES.BATTERY]:
        typeof snapshot.battery === 'number' ? Math.round(snapshot.battery) : null,
    };
    return Object.entries(values)
      .filter(([, value]) => value !== null)
      .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
  },

  async setValue(api, info, featureKey) {
    throw new Error(`The feature "${featureKey}" cannot be controlled`);
  },
};

function numberOrNull(value) {
  const number = typeof value === 'string' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? number : null;
}

// Readings are lists of `{ ts (seconds), value }`.
function newestReading(readings) {
  if (!Array.isArray(readings)) {
    return null;
  }
  let newest = null;
  for (const reading of readings) {
    const value = numberOrNull(reading?.value);
    if (value !== null && (!newest || (reading.ts ?? 0) > (newest.ts ?? 0))) {
      newest = { ts: reading.ts ?? 0, value };
    }
  }
  return newest;
}
