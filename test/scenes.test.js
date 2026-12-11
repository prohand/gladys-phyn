import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VALVE_ID } from './helpers/fakePhyn.js';
import { startIntegration } from './helpers/setup.js';

const VALVE = 'ext:test-integration:shutoff-valve:A1B2C3D4E5F6';
const SENSOR = 'ext:test-integration:water-sensor:PW1-77AA';

test('set_valve closes and opens the water', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  const closed = await gladys.fake.sceneAction('set_valve', { device: VALVE, state: 'close' });
  assert.deepEqual(closed, { success: true, data: { outputs: { valve_open: false } } });
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Close');
  assert.equal(gladys.fake.lastState(`${VALVE}:valve`), 0);

  const opened = await gladys.fake.sceneAction('set_valve', { device: VALVE, state: 'open' });
  assert.equal(opened.data.outputs.valve_open, true);
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Open');
  assert.deepEqual(gladys.fake.sceneEvents, [], 'an action never fires a scene event');
});

test('set_valve fails on a device without a valve or an unknown device', async (t) => {
  const { gladys } = await startIntegration(t);
  const sensor = await gladys.fake.sceneAction('set_valve', { device: SENSOR, state: 'close' });
  assert.equal(sensor.success, false);
  assert.match(sensor.error, /no shutoff valve/);
  const unknown = await gladys.fake.sceneAction('set_valve', { device: 'ext:x:y', state: 'close' });
  assert.equal(unknown.success, false);
  const badState = await gladys.fake.sceneAction('set_valve', { device: VALVE, state: 'half' });
  assert.equal(badState.success, false);
});

test('set_away_mode switches the away mode', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  const ack = await gladys.fake.sceneAction('set_away_mode', { device: VALVE, enabled: true });
  assert.equal(ack.data.outputs.away_mode, true);
  assert.equal(cloud.preferences[VALVE_ID][0].value, 'true');
  assert.equal(gladys.fake.lastState(`${VALVE}:away-mode`), 1);
});

test('run_leak_test starts a test', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  const ack = await gladys.fake.sceneAction('run_leak_test', { device: VALVE, extended: false });
  assert.equal(ack.data.outputs.started, true);
  const request = cloud.requests.at(-1);
  assert.equal(request.path, `/devices/${VALVE_ID}/health_tests`);
  assert.deepEqual(request.body, { initiator: 'App', test_duration: 's' });
});

test('refresh reads everything and counts the alerts and leaks', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  cloud.alertSummary = { [VALVE_ID]: { leak: 2, high_pressure: 1 } };
  const ack = await gladys.fake.sceneAction('refresh');
  assert.deepEqual(ack.data.outputs, { devices: 2, active_alerts: 2, leaks: 1 });
});
