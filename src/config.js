// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or with numbers typed as strings.
// -----------------------------------------------------------------------------

export const UNIT_SYSTEMS = { METRIC: 'metric', IMPERIAL: 'imperial' };

// Bounds of the refresh interval, in seconds (mirrors the manifest min/max).
const MIN_POLL_SECONDS = 60;
const MAX_POLL_SECONDS = 3600;

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  // Phyn reports US units; Gladys gets °C/bar ('metric') or °F/psi
  // ('imperial'). Volumes are always liters: Gladys has no gallon unit.
  unit_system: UNIT_SYSTEMS.METRIC,
  // Seconds between two reads of the Phyn cloud (the Home Assistant
  // integration reads it once a minute too).
  poll_frequency: 60,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const pollFrequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    unit_system:
      raw.unit_system === UNIT_SYSTEMS.IMPERIAL ? UNIT_SYSTEMS.IMPERIAL : UNIT_SYSTEMS.METRIC,
    poll_frequency: Number.isFinite(pollFrequency)
      ? Math.min(MAX_POLL_SECONDS, Math.max(MIN_POLL_SECONDS, pollFrequency))
      : DEFAULT_CONFIG.poll_frequency,
  };
}

/** True when the account credentials are filled in. */
export function hasCredentials(config) {
  return Boolean(config.email && config.password);
}
