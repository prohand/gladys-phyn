import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PhynApi } from '../src/phyn/api.js';
import { CognitoAuth, PhynAuthError, PhynRequestError } from '../src/phyn/cognito.js';
import { VALVE_ID, createCloud, createFetch } from './helpers/fakePhyn.js';

function setup(overrides = {}) {
  const cloud = createCloud();
  let clock = 1_000_000;
  const api = new PhynApi({
    username: 'me@example.com',
    password: 'secret-password',
    fetch: createFetch(cloud),
    now: () => clock,
    ...overrides,
  });
  return { cloud, api, tick: (ms) => (clock += ms) };
}

const cognitoCalls = (cloud) =>
  cloud.requests
    .filter((r) => r.host.startsWith('cognito'))
    .map((r) => r.body.AuthFlow ?? r.body.ChallengeName);

test('logs in with SRP and sends the access token to the Phyn API', async () => {
  const { cloud, api } = setup();
  const homes = await api.getHomes();
  assert.equal(homes.length, 1);
  assert.deepEqual(cognitoCalls(cloud), ['USER_SRP_AUTH', 'PASSWORD_VERIFIER']);
  const srp = cloud.requests[0];
  assert.equal(srp.body.AuthParameters.USERNAME, 'me@example.com');
  assert.match(srp.body.AuthParameters.SRP_A, /^[0-9a-f]+$/);
  assert.equal(srp.body.AuthParameters.PASSWORD, undefined, 'the password never leaves');
  const challenge = cloud.requests[1].body;
  assert.equal(challenge.ChallengeResponses.USERNAME, 'internal-user');
  assert.equal(challenge.Session, 'session-1');
  assert.ok(challenge.ChallengeResponses.PASSWORD_CLAIM_SIGNATURE);
  const call = cloud.requests[2];
  assert.equal(call.path, '/homes');
  assert.equal(call.query.get('user_id'), 'me@example.com');
  assert.equal(call.headers.Authorization, 'access-1');
  assert.ok(call.headers['x-api-key']);
});

test('the token is reused, then renewed with the refresh token before it expires', async () => {
  const { cloud, api, tick } = setup();
  await api.getHomes();
  await api.getHomes();
  assert.deepEqual(cognitoCalls(cloud), ['USER_SRP_AUTH', 'PASSWORD_VERIFIER']);
  tick(3600 * 1000);
  await api.getHomes();
  assert.deepEqual(cognitoCalls(cloud), [
    'USER_SRP_AUTH',
    'PASSWORD_VERIFIER',
    'REFRESH_TOKEN_AUTH',
  ]);
  assert.equal(cloud.requests.at(-1).headers.Authorization, 'access-2');
});

test('a refused token is renewed once and the call retried', async () => {
  const { cloud, api } = setup();
  await api.getHomes();
  api.auth.accessToken = 'revoked';
  const homes = await api.getHomes();
  assert.equal(homes.length, 1);
  assert.deepEqual(cognitoCalls(cloud), [
    'USER_SRP_AUTH',
    'PASSWORD_VERIFIER',
    'REFRESH_TOKEN_AUTH',
  ]);
});

test('wrong credentials are an authentication error', async () => {
  const { cloud, api } = setup();
  cloud.password = 'changed';
  await assert.rejects(api.getHomes(), PhynAuthError);
  const unknown = setup({ username: 'nobody@example.com' });
  await assert.rejects(unknown.api.getHomes(), /User does not exist/);
});

test('missing credentials are refused before any request', async () => {
  const auth = new CognitoAuth({
    username: '',
    password: '',
    fetch: () => assert.fail('no request'),
  });
  await assert.rejects(auth.login(), PhynAuthError);
});

test('a network failure or a server error is a request error', async () => {
  const down = setup({
    fetch: async () => {
      throw new Error('getaddrinfo ENOTFOUND');
    },
  });
  await assert.rejects(down.api.getHomes(), PhynRequestError);

  const { cloud, api } = setup();
  cloud.failures['/homes'] = 500;
  await assert.rejects(
    api.getHomes(),
    (err) => err instanceof PhynRequestError && err.status === 500,
  );
});

test('the commands reach the right endpoints', async () => {
  const { cloud, api } = setup();
  await api.setValve(VALVE_ID, false);
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Close');
  await api.setValve(VALVE_ID, true);
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Open');
  await api.setAutoShutoff(VALVE_ID, false);
  assert.equal(cloud.autoShutoff[VALVE_ID].auto_shutoff_enable, false);
  await api.setAwayMode(VALVE_ID, true);
  const prefs = await api.getPreferences(VALVE_ID);
  assert.equal(prefs.find((p) => p.name === 'leak_sensitivity_away_mode').value, 'true');
  await api.runLeakTest(VALVE_ID, true);
  const leakTest = cloud.requests.at(-1);
  assert.equal(leakTest.method, 'POST');
  assert.deepEqual(leakTest.body, { initiator: 'App', test_duration: 'e' });
});

test('the readings come back as the cloud sends them', async () => {
  const { cloud, api } = setup();
  const state = await api.getDeviceState(VALVE_ID);
  assert.equal(state.sov_status.v, 'Open');
  await api.getConsumption(VALVE_ID, '2026/12/11');
  const consumption = cloud.requests.at(-1);
  assert.equal(consumption.query.get('duration'), '2026/12/11');
  const tests = await api.getHealthTests(VALVE_ID);
  assert.equal(tests.data.length, 1);
  assert.equal(cloud.requests.at(-1).query.get('list_type'), 'grouped');
  await api.getLatestAlerts('home-1');
  assert.match(cloud.requests.at(-1).query.get('type'), /leak/);
});
