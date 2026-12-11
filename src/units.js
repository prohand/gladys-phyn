// -----------------------------------------------------------------------------
// Unit conversions. The Phyn cloud speaks US units (gallons, gallons per
// minute, psi, °F); Gladys gets liters and m³/h, and °C/bar or °F/psi
// depending on the `unit_system` of the config.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_UNITS } from '@gladysassistant/integration-sdk';
import { UNIT_SYSTEMS } from './config.js';

export const LITERS_PER_GALLON = 3.785411784;
const BAR_PER_PSI = 0.0689475729;

const round = (value, digits) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** Gallons -> liters (null when unknown). */
export function gallonsToLiters(gallons) {
  return isNumber(gallons) ? round(gallons * LITERS_PER_GALLON, 2) : null;
}

/** Gallons -> cubic meters (null when unknown). */
export function gallonsToCubicMeters(gallons) {
  return isNumber(gallons) ? round((gallons * LITERS_PER_GALLON) / 1000, 3) : null;
}

/** Gallons per minute -> cubic meters per hour (null when unknown). */
export function gpmToCubicMetersPerHour(gpm) {
  return isNumber(gpm) ? round((gpm * LITERS_PER_GALLON * 60) / 1000, 3) : null;
}

/** Gallons per minute -> liters per minute, for the texts shown to people. */
export function gpmToLitersPerMinute(gpm) {
  return isNumber(gpm) ? round(gpm * LITERS_PER_GALLON, 1) : null;
}

/** °F -> the configured temperature unit. */
export function convertTemperature(fahrenheit, unitSystem) {
  if (!isNumber(fahrenheit)) {
    return null;
  }
  return unitSystem === UNIT_SYSTEMS.IMPERIAL
    ? round(fahrenheit, 1)
    : round(((fahrenheit - 32) * 5) / 9, 1);
}

/** psi -> the configured pressure unit. */
export function convertPressure(psi, unitSystem) {
  if (!isNumber(psi)) {
    return null;
  }
  return unitSystem === UNIT_SYSTEMS.IMPERIAL ? round(psi, 1) : round(psi * BAR_PER_PSI, 2);
}

export function temperatureUnit(unitSystem) {
  return unitSystem === UNIT_SYSTEMS.IMPERIAL
    ? DEVICE_FEATURE_UNITS.FAHRENHEIT
    : DEVICE_FEATURE_UNITS.CELSIUS;
}

export function pressureUnit(unitSystem) {
  return unitSystem === UNIT_SYSTEMS.IMPERIAL ? DEVICE_FEATURE_UNITS.PSI : DEVICE_FEATURE_UNITS.BAR;
}

/** Short unit labels for the widget tiles (≤ 6 characters). */
export function unitLabels(unitSystem) {
  return unitSystem === UNIT_SYSTEMS.IMPERIAL
    ? { temperature: '°F', pressure: 'psi' }
    : { temperature: '°C', pressure: 'bar' };
}
