// -----------------------------------------------------------------------------
// Phyn cloud REST API (https://api.phyn.com).
//
// The endpoints are those of the Phyn mobile app, as used by the Home
// Assistant integration (aiophyn library). Only the calls this integration
// needs are wrapped. Every response is in US units: gallons, gallons per
// minute, psi, degrees Fahrenheit (conversions in src/units.js).
// -----------------------------------------------------------------------------

import { CognitoAuth, PhynAuthError, PhynRequestError } from './cognito.js';

export const API_BASE = 'https://api.phyn.com';

// Public key of the Phyn app's API gateway (shipped in the app): not a secret.
const API_KEY = 'E7nfOgW6VI64fYpifiZSr6Me5w1Upe155zbu4lq8';
const REQUEST_TIMEOUT_MS = 15_000;

// Alert types the Phyn cloud knows (aiophyn's list, plus the water sensor ones).
export const ALERT_TYPES = [
  'battery',
  'freeze_warn',
  'high_humidity',
  'high_pressure',
  'humidity',
  'leak',
  'low_humidity',
  'low_temperature',
  'offline_leak',
  'periodic_leak',
  'pinhole_leak',
  'temperature',
  'water_detected',
];

export class PhynApi {
  /**
   * @param {object} options
   * @param {string} options.username  Phyn account e-mail
   * @param {string} options.password
   * @param {typeof fetch} [options.fetch]  injectable for the tests
   * @param {() => number} [options.now]
   */
  constructor({ username, password, fetch = globalThis.fetch, now = Date.now }) {
    this.username = username;
    this.fetch = fetch;
    this.auth = new CognitoAuth({ username, password, fetch, now });
  }

  async request(method, path, { query, body } = {}, retry = true) {
    const url = new URL(path, API_BASE);
    for (const [key, value] of Object.entries(query ?? {})) {
      url.searchParams.set(key, String(value));
    }
    const token = await this.auth.getAccessToken();
    let response;
    try {
      response = await this.fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
          Authorization: token,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new PhynRequestError(`Could not reach the Phyn cloud (${err.message})`);
    }
    if (response.status === 401 || response.status === 403) {
      if (retry) {
        // Token revoked server-side: renew it once and retry.
        this.auth.invalidate();
        return this.request(method, path, { query, body }, false);
      }
      throw new PhynAuthError(`The Phyn cloud refused the session (${response.status})`);
    }
    if (!response.ok) {
      // The path carries the device id, never a secret: safe to log.
      throw new PhynRequestError(
        `Phyn cloud error ${response.status} on ${method} ${url.pathname}`,
        response.status,
      );
    }
    const text = await response.text();
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  /** Log in (or check the credentials). */
  async login() {
    await this.auth.login();
  }

  /** Homes of the account, each with `devices: [{ device_id, product_code }]`. */
  async getHomes() {
    const homes = await this.request('GET', '/homes', { query: { user_id: this.username } });
    return Array.isArray(homes) ? homes : [];
  }

  /** Live state of a device: sov_status, flow, pressure, temperature, online_status... */
  getDeviceState(deviceId) {
    return this.request('GET', `/devices/${encodeURIComponent(deviceId)}/state`);
  }

  /** Consumption of one day (`YYYY/MM/DD`): `{ water_consumption }` in gallons. */
  getConsumption(deviceId, day) {
    return this.request('GET', `/devices/${encodeURIComponent(deviceId)}/consumption/details`, {
      query: { device_id: deviceId, duration: day, precision: 6 },
    });
  }

  /** `{ auto_shutoff_enable }` */
  getAutoShutoff(deviceId) {
    return this.request('GET', `/devices/${encodeURIComponent(deviceId)}/auto_shutoff`);
  }

  /** `[{ name, value }]`, e.g. leak_sensitivity_away_mode = "true". */
  async getPreferences(deviceId) {
    const prefs = await this.request('GET', `/preferences/device/${encodeURIComponent(deviceId)}`);
    return Array.isArray(prefs) ? prefs : [];
  }

  setPreference(deviceId, name, value) {
    return this.request('POST', `/preferences/device/${encodeURIComponent(deviceId)}`, {
      body: [{ device_id: deviceId, name, value: value ? 'true' : 'false' }],
    });
  }

  setAwayMode(deviceId, enabled) {
    return this.setPreference(deviceId, 'leak_sensitivity_away_mode', enabled);
  }

  /** Open (true) or close (false) the shutoff valve. */
  setValve(deviceId, open) {
    return this.request(
      'POST',
      `/devices/${encodeURIComponent(deviceId)}/sov/${open ? 'Open' : 'Close'}`,
    );
  }

  setAutoShutoff(deviceId, enabled) {
    return this.request(
      'POST',
      `/devices/${encodeURIComponent(deviceId)}/auto_shutoff/status/${enabled ? 'Enable' : 'Disable'}`,
    );
  }

  /** Start a leak (health) test: the valve closes for a few minutes. */
  runLeakTest(deviceId, extended = false) {
    return this.request('POST', `/devices/${encodeURIComponent(deviceId)}/health_tests`, {
      body: { initiator: 'App', test_duration: extended ? 'e' : 's' },
    });
  }

  /** `{ data: [{ end_time, is_leak, is_warn, ... }] }` */
  getHealthTests(deviceId) {
    return this.request('GET', `/devices/${encodeURIComponent(deviceId)}/health_tests`, {
      query: { list_type: 'grouped' },
    });
  }

  /** Active alerts per device: `{ <device_id>: { <alert_type>: count } }`. */
  async getActiveAlertSummary() {
    const summary = await this.request('GET', '/alerts/summary/active', {
      query: { user_id: this.username, filter_type: 'unresolved' },
    });
    return summary && typeof summary === 'object' ? summary : {};
  }

  /** Latest alerts of a home, newest first: `[{ id, device_id, alert_type, message }]`. */
  async getLatestAlerts(homeId, limit = 20) {
    const alerts = await this.request('GET', '/alerts/latest', {
      query: { user_id: this.username, home_id: homeId, type: ALERT_TYPES.join(','), limit },
    });
    return Array.isArray(alerts) ? alerts : [];
  }

  /** Water sensor (PW1) readings over a window (millisecond timestamps). */
  async getWaterStatistics(deviceId, fromTs, toTs) {
    const stats = await this.request(
      'GET',
      `/devices/${encodeURIComponent(deviceId)}/water_statistics/history/`,
      { query: { from_ts: fromTs, to_ts: toTs } },
    );
    return Array.isArray(stats) ? stats : [];
  }
}
