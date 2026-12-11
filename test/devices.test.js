import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  blueprintForProduct,
  buildDiscoveredDevices,
  devicesFromHomes,
  featureKeyOf,
} from '../src/devices/index.js';
import { latestHealthTest } from '../src/devices/shutoffValve.js';
import { normalizeConfig } from '../src/config.js';

const gladys = createFakeGladys();
const homes = [
  {
    id: 'h1',
    name: 'Home',
    devices: [
      { device_id: 'V1', product_code: 'PP1' },
      { device_id: 'S1', product_code: 'PW1' },
      { device_id: 'C1', product_code: 'PC1' },
    ],
  },
];
const infos = devicesFromHomes(homes);

for (const unitSystem of ['metric', 'imperial']) {
  const config = normalizeConfig({ unit_system: unitSystem });

  test(`Gladys accepts the discovery payload (${unitSystem})`, async () => {
    // The fake checks it like the host API: external_id prefix, known
    // category/type/unit, and the columns every feature needs.
    const fresh = createFakeGladys();
    await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, infos, config));
    assert.equal(fresh.fake.discoveredDevices.length, 2);
  });

  test(`every feature carries the columns Gladys needs to create it (${unitSystem})`, () => {
    for (const device of buildDiscoveredDevices(gladys, infos, config)) {
      for (const feature of device.features) {
        const where = `${device.name} / ${feature.name}`;
        assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
        assert.ok(Number.isFinite(feature.min), `${where}: min`);
        assert.ok(Number.isFinite(feature.max), `${where}: max`);
        assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
        assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
        assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
      }
    }
  });
}

test('the supported products are kept, with stable external ids', () => {
  assert.deepEqual(
    infos.map((info) => [info.id, info.productCode, info.name]),
    [
      ['V1', 'PP1', 'Phyn Plus'],
      ['S1', 'PW1', 'Phyn Smart Water Sensor'],
    ],
  );
  const [valve, sensor] = buildDiscoveredDevices(gladys, infos, normalizeConfig());
  assert.equal(valve.external_id, 'ext:test-integration:shutoff-valve:V1');
  assert.equal(sensor.external_id, 'ext:test-integration:water-sensor:S1');
  assert.ok(valve.features.some((f) => f.external_id === `${valve.external_id}:valve`));
});

test('several homes name their devices after the home', () => {
  const two = devicesFromHomes([
    { id: 'a', name: 'City', devices: [{ device_id: 'V1', product_code: 'PP2' }] },
    { id: 'b', name: 'Lake', devices: [{ device_id: 'V2', product_code: 'PP2' }] },
  ]);
  assert.deepEqual(
    two.map((info) => info.name),
    ['Phyn Plus - City', 'Phyn Plus - Lake'],
  );
});

test('only the valve switches are controllable', () => {
  for (const device of buildDiscoveredDevices(gladys, infos, normalizeConfig())) {
    const writable = device.features
      .filter((f) => !f.read_only)
      .map((f) => featureKeyOf(device.external_id, f.external_id));
    const expected = device.external_id.includes('shutoff-valve')
      ? ['valve', 'away-mode', 'auto-shutoff']
      : [];
    assert.deepEqual(writable, expected);
  }
});

test('every product code belongs to a single blueprint', () => {
  const codes = DEVICE_BLUEPRINTS.flatMap((bp) => bp.productCodes);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(blueprintForProduct('PC1'), undefined);
});

test('the latest leak test is the one that ended last', () => {
  assert.equal(latestHealthTest(null), null);
  assert.deepEqual(
    latestHealthTest({
      data: [
        { hd_id: 'a', end_time: 5, is_leak: false, is_warn: true },
        { hd_id: 'b', end_time: 9, is_leak: true },
        { hd_id: 'c', end_time: null },
      ],
    }),
    { id: 'b', endTime: 9, result: 'leak' },
  );
});
