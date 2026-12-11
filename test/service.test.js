import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_ID, SENSOR_ID, VALVE_ID } from './helpers/fakePhyn.js';
import { startIntegration } from './helpers/setup.js';
import { phynDay } from '../src/service.js';

const VALVE = 'ext:test-integration:shutoff-valve:A1B2C3D4E5F6';
const SENSOR = 'ext:test-integration:water-sensor:PW1-77AA';

test('on connection: devices published, read once, status connected', async (t) => {
  const { gladys } = await startIntegration(t);
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.external_id),
    [VALVE, SENSOR],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
  // US units converted: 1.5 gpm, 60 psi, 68 °F, 52.4 gal today, 1000 gal meter.
  assert.equal(gladys.fake.lastState(`${VALVE}:valve`), 1);
  assert.equal(gladys.fake.lastState(`${VALVE}:flow`), 0.341);
  assert.equal(gladys.fake.lastState(`${VALVE}:pressure`), 4.14);
  assert.equal(gladys.fake.lastState(`${VALVE}:temperature`), 20);
  assert.equal(gladys.fake.lastState(`${VALVE}:consumption-today`), 198.36);
  assert.equal(gladys.fake.lastState(`${VALVE}:consumption-total`), 3.785);
  assert.equal(gladys.fake.lastState(`${VALVE}:auto-shutoff`), 1);
  assert.equal(gladys.fake.lastState(`${VALVE}:away-mode`), 0);
  assert.equal(gladys.fake.lastState(`${VALVE}:leak`), 0);
  // The water sensor: 59 °F, 48.2 %, 87 %, dry.
  assert.equal(gladys.fake.lastState(`${SENSOR}:temperature`), 15);
  assert.equal(gladys.fake.lastState(`${SENSOR}:humidity`), 48.2);
  assert.equal(gladys.fake.lastState(`${SENSOR}:battery`), 87);
  assert.equal(gladys.fake.lastState(`${SENSOR}:water`), 0);
  assert.deepEqual(
    gladys.fake.transports.map((e) => [e.device_external_id, e.transport]),
    [
      [VALVE, 'cloud'],
      [SENSOR, 'cloud'],
    ],
  );
  assert.deepEqual(gladys.fake.sceneEvents, [], 'the history is not replayed');
});

test('imperial units keep °F and psi', async (t) => {
  const { gladys } = await startIntegration(t, {
    config: { email: 'me@example.com', password: 'secret-password', unit_system: 'imperial' },
  });
  assert.equal(gladys.fake.lastState(`${VALVE}:temperature`), 68);
  assert.equal(gladys.fake.lastState(`${VALVE}:pressure`), 60);
  const pressure = gladys.fake.discoveredDevices[0].features.find((f) =>
    f.external_id.endsWith(':pressure'),
  );
  assert.equal(pressure.unit, 'psi');
});

test('without credentials: nothing is published, the user is told why', async (t) => {
  const { gladys, cloud } = await startIntegration(t, { config: {} });
  assert.deepEqual(gladys.fake.discoveredDevices, []);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /mot de passe/);
  assert.equal(cloud.requests.length, 0);
});

test('a refused login is reported in the Configuration screen', async (t) => {
  const { createCloud } = await import('./helpers/fakePhyn.js');
  const cloud = createCloud();
  cloud.password = 'changed-in-the-app';
  const { gladys } = await startIntegration(t, { cloud });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /e-mail and password/);
});

test('an unchanged reading is not sent again', async (t) => {
  const { gladys, service } = await startIntegration(t);
  const count = gladys.fake.states.length;
  await service.refresh();
  assert.equal(gladys.fake.states.length, count);
});

test('a new alert fires alert_received once, with its details', async (t) => {
  const { gladys, cloud, service } = await startIntegration(t);
  cloud.latestAlerts[HOME_ID] = [
    { id: 'al-2', device_id: VALVE_ID, alert_type: 'leak', message: 'Leak detected at main line' },
    {
      id: 'al-1',
      device_id: SENSOR_ID,
      alert_type: 'water_detected',
      message: 'Water under the sink',
    },
  ];
  cloud.alertSummary = { [VALVE_ID]: { leak: 1 }, [SENSOR_ID]: { water_detected: 1 } };
  await service.refresh();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => [e.key, e.data.device, e.data.alert_type]),
    [
      ['alert_received', SENSOR, 'water_detected'],
      ['alert_received', VALVE, 'leak'],
    ],
    'oldest first',
  );
  assert.equal(gladys.fake.sceneEvents[1].data.message, 'Leak detected at main line');
  assert.equal(gladys.fake.sceneEvents[1].data.device_name, 'Phyn Plus');
  assert.equal(gladys.fake.lastState(`${VALVE}:leak`), 1);
  assert.equal(gladys.fake.lastState(`${SENSOR}:water`), 1);

  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 2, 'never twice');
});

test('alerts already there at startup are not replayed', async (t) => {
  const { createCloud } = await import('./helpers/fakePhyn.js');
  const cloud = createCloud();
  cloud.latestAlerts[HOME_ID] = [{ id: 'old', device_id: VALVE_ID, alert_type: 'leak' }];
  const { gladys, service } = await startIntegration(t, { cloud });
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('offline then online fires connection_changed and flips the badge', async (t) => {
  const { gladys, cloud, service } = await startIntegration(t);
  cloud.states[VALVE_ID].online_status = { v: 'offline' };
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents.at(-1), {
    key: 'connection_changed',
    data: { device: VALVE, device_name: 'Phyn Plus', status: 'offline' },
  });
  assert.equal(gladys.fake.transports.at(-2).transport, 'unreachable');
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1, 'one event per transition');
  cloud.states[VALVE_ID].online_status = { v: 'online' };
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.at(-1).data.status, 'online');
});

test('a finished leak test fires leak_test_completed with its result', async (t) => {
  const { gladys, cloud, service } = await startIntegration(t);
  await service.runLeakTest(VALVE, false);
  await service.refresh(); // the valve reports LeakExp: the tests are read
  assert.equal(gladys.fake.lastState(`${VALVE}:valve`), 0, 'closed during the test');
  cloud.states[VALVE_ID].sov_status = { v: 'Open' };
  cloud.healthTests[VALVE_ID].data.push({
    hd_id: 't2',
    end_time: 2000,
    is_leak: false,
    is_warn: true,
  });
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents.at(-1), {
    key: 'leak_test_completed',
    data: { device: VALVE, device_name: 'Phyn Plus', result: 'warning' },
  });
});

test('the valve, away mode and auto shutoff are controlled from Gladys', async (t) => {
  const { gladys, cloud, created } = await startIntegration(t);
  const valve = created(0);
  const feature = (key) => valve.features.find((f) => f.external_id === `${VALVE}:${key}`);

  assert.deepEqual(await gladys.fake.setValue(valve, feature('valve'), 0), { success: true });
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Close');
  assert.equal(gladys.fake.lastState(`${VALVE}:valve`), 0);

  await gladys.fake.setValue(valve, feature('away-mode'), 1);
  assert.equal(cloud.preferences[VALVE_ID][0].value, 'true');
  assert.equal(gladys.fake.lastState(`${VALVE}:away-mode`), 1);

  await gladys.fake.setValue(valve, feature('auto-shutoff'), 0);
  assert.equal(cloud.autoShutoff[VALVE_ID].auto_shutoff_enable, false);

  const refused = await gladys.fake.setValue(valve, feature('flow'), 1);
  assert.equal(refused.success, false);
});

test('a device read failure does not stop the others', async (t) => {
  const { gladys, cloud, service } = await startIntegration(t);
  cloud.failures[`/devices/${SENSOR_ID}/state`] = 500;
  cloud.failures[`/devices/${SENSOR_ID}/water_statistics/history/`] = 500;
  cloud.states[VALVE_ID].pressure = { v: 70 };
  const result = await service.refresh();
  assert.equal(result.failures, 1);
  assert.equal(gladys.fake.lastState(`${VALVE}:pressure`), 4.83);
});

test('the scan request lists the devices again', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  cloud.homes[0].devices.push({ device_id: 'NEW', product_code: 'PP1' });
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 3);
});

test('a config update lists the devices again', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  cloud.homes = [];
  await gladys.fake.configUpdated({
    email: 'me@example.com',
    password: 'secret-password',
    unit_system: 'imperial',
  });
  assert.equal(gladys.fake.discoveredDevices.length, 0);
});

test('the test_connection action reports what it found', async (t) => {
  const { gladys } = await startIntegration(t);
  const ack = await gladys.fake.action('test_connection');
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /2 device\(s\) found in 1 home/);
  assert.match(ack.data.message.fr, /2 appareil/);
});

test('phynDay formats the local day', () => {
  assert.equal(phynDay(new Date(2026, 0, 5, 10)), '2026/01/05');
});
