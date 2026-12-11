import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';
import {
  convertPressure,
  convertTemperature,
  gallonsToCubicMeters,
  gallonsToLiters,
  gpmToCubicMetersPerHour,
} from '../src/units.js';

test('normalizeConfig fills the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig fixes the types and bounds', () => {
  const config = normalizeConfig({
    email: '  me@example.com ',
    password: 'pw',
    unit_system: 'nonsense',
    poll_frequency: '10',
  });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.unit_system, 'metric');
  assert.equal(config.poll_frequency, 60, 'one minute minimum');
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 60);
  assert.equal(normalizeConfig({ unit_system: 'imperial' }).unit_system, 'imperial');
});

test('hasCredentials needs both the e-mail and the password', () => {
  assert.equal(hasCredentials(normalizeConfig({ email: 'me@example.com' })), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'me@example.com', password: 'x' })), true);
});

test('US units are converted for Gladys', () => {
  assert.equal(gallonsToLiters(10), 37.85);
  assert.equal(gallonsToCubicMeters(1000), 3.785);
  assert.equal(gpmToCubicMetersPerHour(1), 0.227);
  assert.equal(convertTemperature(68, 'metric'), 20);
  assert.equal(convertTemperature(68, 'imperial'), 68);
  assert.equal(convertPressure(60, 'metric'), 4.14);
  assert.equal(convertPressure(60, 'imperial'), 60);
  assert.equal(convertTemperature(undefined, 'metric'), null);
  assert.equal(gallonsToLiters(null), null);
});
