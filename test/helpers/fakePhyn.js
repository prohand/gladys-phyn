// A fake Phyn cloud (Cognito + api.phyn.com) behind an injectable `fetch`:
// the tests never touch the network. `cloud` holds the data it serves and
// records every request; tweak it between calls like the real cloud changes.

import { readFileSync } from 'node:fs';
import { PhynApi } from '../../src/phyn/api.js';

const vector = JSON.parse(
  readFileSync(new URL('../fixtures/srp-vector.json', import.meta.url), 'utf8'),
);

export const VALVE_ID = 'A1B2C3D4E5F6';
export const SENSOR_ID = 'PW1-77AA';
export const HOME_ID = 'home-1';

export function createCloud() {
  return {
    password: 'secret-password',
    homes: [
      {
        id: HOME_ID,
        name: 'Lake house',
        devices: [
          { device_id: VALVE_ID, product_code: 'PP2' },
          { device_id: SENSOR_ID, product_code: 'PW1' },
          { device_id: 'CLASSIC-1', product_code: 'PC1' }, // not supported yet
        ],
      },
    ],
    states: {
      [VALVE_ID]: {
        sov_status: { v: 'Open' },
        flow: { v: 1.5 },
        pressure: { v: 60 },
        temperature: { mean: 68 },
        consumption: { v: 1000 },
        online_status: { v: 'online' },
        fw_version: '5.2.1',
      },
      [SENSOR_ID]: { online_status: { v: 'online' } },
    },
    consumption: { [VALVE_ID]: { water_consumption: 52.4 } },
    autoShutoff: { [VALVE_ID]: { auto_shutoff_enable: true } },
    preferences: {
      [VALVE_ID]: [
        { name: 'leak_sensitivity_away_mode', value: 'false' },
        { name: 'scheduler_enable', value: 'true' },
      ],
    },
    healthTests: {
      [VALVE_ID]: { data: [{ hd_id: 't1', end_time: 1000, is_leak: false, is_warn: false }] },
    },
    waterStatistics: {
      [SENSOR_ID]: [
        {
          ts: 1_700_000_000_000,
          battery_level: 87,
          temperature: [{ ts: 1_700_000_000, value: 59 }],
          humidity: [{ ts: 1_700_000_000, value: 48.2 }],
          alerts: { water: false },
        },
      ],
    },
    alertSummary: {},
    latestAlerts: { [HOME_ID]: [] },
    requests: [],
    failures: {}, // path -> status to answer instead
    tokenCounter: 0,
  };
}

const json = (status, body) =>
  new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export function createFetch(cloud) {
  return async function fakeFetch(input, init = {}) {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    const headers = init.headers ?? {};
    cloud.requests.push({
      host: url.host,
      method,
      path: url.pathname,
      query: url.searchParams,
      body,
      headers,
    });

    if (url.host === 'cognito-idp.us-east-1.amazonaws.com') {
      const target = headers['X-Amz-Target'];
      if (target.endsWith('InitiateAuth') && body.AuthFlow === 'USER_SRP_AUTH') {
        if (body.AuthParameters.USERNAME !== 'me@example.com') {
          return json(400, { __type: 'UserNotFoundException', message: 'User does not exist.' });
        }
        return json(200, {
          ChallengeName: 'PASSWORD_VERIFIER',
          Session: 'session-1',
          ChallengeParameters: {
            USERNAME: 'internal-user',
            USER_ID_FOR_SRP: vector.userId,
            SRP_B: vector.srpB,
            SALT: vector.salt,
            SECRET_BLOCK: vector.secretBlock,
          },
        });
      }
      if (target.endsWith('RespondToAuthChallenge')) {
        // The fake cannot check an SRP proof; the configured password is
        // checked by the test through `cloud.password` instead.
        if (cloud.password !== 'secret-password') {
          return json(400, {
            __type: 'NotAuthorizedException',
            message: 'Incorrect username or password.',
          });
        }
        cloud.tokenCounter += 1;
        return json(200, {
          AuthenticationResult: {
            AccessToken: `access-${cloud.tokenCounter}`,
            IdToken: 'id-token',
            RefreshToken: 'refresh-token',
            ExpiresIn: 3600,
          },
        });
      }
      if (target.endsWith('InitiateAuth') && body.AuthFlow === 'REFRESH_TOKEN_AUTH') {
        cloud.tokenCounter += 1;
        return json(200, {
          AuthenticationResult: { AccessToken: `access-${cloud.tokenCounter}`, ExpiresIn: 3600 },
        });
      }
      return json(400, { __type: 'InvalidParameterException' });
    }

    if (url.host !== 'api.phyn.com') {
      throw new Error(`Unexpected host ${url.host}`);
    }
    if (!headers.Authorization?.startsWith('access-')) {
      return json(401, { message: 'Unauthorized' });
    }
    if (cloud.failures[url.pathname]) {
      return json(cloud.failures[url.pathname], { message: 'failure' });
    }

    const path = url.pathname;
    let match;
    if (path === '/homes') {
      return json(200, cloud.homes);
    }
    if (path === '/alerts/summary/active') {
      return json(200, cloud.alertSummary);
    }
    if (path === '/alerts/latest') {
      return json(200, cloud.latestAlerts[url.searchParams.get('home_id')] ?? []);
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/state$/))) {
      return json(200, cloud.states[match[1]] ?? {});
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/consumption\/details$/))) {
      return json(200, cloud.consumption[match[1]] ?? {});
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/auto_shutoff$/))) {
      return json(200, cloud.autoShutoff[match[1]] ?? {});
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/auto_shutoff\/status\/(Enable|Disable)$/))) {
      cloud.autoShutoff[match[1]] = { auto_shutoff_enable: match[2] === 'Enable' };
      return json(200, { status: 'ok' });
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/sov\/(Open|Close)$/))) {
      cloud.states[match[1]].sov_status = { v: match[2] };
      return json(200, { status: 'ok' });
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/health_tests$/))) {
      if (method === 'POST') {
        cloud.states[match[1]].sov_status = { v: 'LeakExp' };
        return json(200, { status: 'ok' });
      }
      return json(200, cloud.healthTests[match[1]] ?? { data: [] });
    }
    if ((match = path.match(/^\/devices\/([^/]+)\/water_statistics\/history\/$/))) {
      return json(200, cloud.waterStatistics[match[1]] ?? []);
    }
    if ((match = path.match(/^\/preferences\/device\/([^/]+)$/))) {
      if (method === 'POST') {
        for (const pref of body) {
          const list = (cloud.preferences[match[1]] ??= []);
          const existing = list.find((p) => p.name === pref.name);
          if (existing) existing.value = pref.value;
          else list.push({ name: pref.name, value: pref.value });
        }
        return json(200, { status: 'ok' });
      }
      return json(200, cloud.preferences[match[1]] ?? []);
    }
    return json(404, { message: `No route ${method} ${path}` });
  };
}

/** A `createApi` for `registerHandlers` / `PhynService`, wired to the fake cloud. */
export function fakeApiFactory(cloud) {
  const fetch = createFetch(cloud);
  return (options) => new PhynApi({ ...options, fetch });
}
