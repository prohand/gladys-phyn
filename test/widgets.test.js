import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { VALVE_ID } from './helpers/fakePhyn.js';
import { startIntegration } from './helpers/setup.js';
import { WATER_OVERVIEW_WIDGET } from '../src/widgets.js';

const VALVE = 'ext:test-integration:shutoff-valve:A1B2C3D4E5F6';
const SENSOR = 'ext:test-integration:water-sensor:PW1-77AA';
const LANGUAGES = ['en', 'fr', 'de', 'es'];

async function content(gladys, settings = {}, language = 'en') {
  const ack = await gladys.fake.widgetGet(WATER_OVERVIEW_WIDGET, { settings, language });
  assert.equal(ack.success, true);
  return ack.data.content;
}

// Every multi-language text of a content carries the four languages.
function assertTranslated(value, where = 'content') {
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertTranslated(item, `${where}[${i}]`));
  } else if (value && typeof value === 'object') {
    if ('en' in value) {
      for (const lang of LANGUAGES) {
        assert.equal(typeof value[lang], 'string', `${where}.${lang}`);
      }
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      assertTranslated(child, `${where}.${key}`);
    }
  }
}

test('the valve overview fits the widget vocabulary and budget', async (t) => {
  const { gladys } = await startIntegration(t);
  const widget = await content(gladys);
  assert.deepEqual(validateWidgetContent(widget), []);
  assertTranslated(widget);
  const tiles = widget.components.filter((c) => c.type === 'value').map((c) => c.device_feature);
  assert.deepEqual(tiles, [
    `${VALVE}:flow`,
    `${VALVE}:pressure`,
    `${VALVE}:temperature`,
    `${VALVE}:consumption-today`,
  ]);
  const published = new Set(
    gladys.fake.discoveredDevices.flatMap((d) => d.features.map((f) => f.external_id)),
  );
  for (const tile of tiles) {
    assert.ok(published.has(tile), `${tile} is a published feature`);
  }
  const status = widget.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value.en, 'Open');
  assert.equal(status.items[1].value.en, 'None');
  const buttons = widget.components.filter((c) => c.type === 'button').map((c) => c.action.key);
  assert.deepEqual(buttons, ['close_valve', 'leak_test']);
});

test('a closed valve offers to open it, and alerts are listed', async (t) => {
  const { gladys, cloud, service } = await startIntegration(t);
  cloud.states[VALVE_ID].sov_status = { v: 'Close' };
  cloud.alertSummary = { [VALVE_ID]: { leak: 1, high_pressure: 1 } };
  await service.refresh();
  const widget = await content(gladys, { device: VALVE });
  assert.deepEqual(validateWidgetContent(widget), []);
  const status = widget.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value.fr, 'Fermée');
  assert.equal(status.items[1].value.en, 'Leak, Pressure');
  const open = widget.components.find((c) => c.type === 'button');
  assert.equal(open.action.key, 'open_valve');
  assert.equal(open.action.confirm, true);
});

test('the water sensor overview', async (t) => {
  const { gladys } = await startIntegration(t);
  const widget = await content(gladys, { device: SENSOR });
  assert.deepEqual(validateWidgetContent(widget), []);
  assertTranslated(widget);
  assert.equal(widget.components.filter((c) => c.type === 'button').length, 0);
  const status = widget.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value.de, 'Trocken');
});

test('without any device, the widget says what to do', async (t) => {
  const { createCloud } = await import('./helpers/fakePhyn.js');
  const cloud = createCloud();
  cloud.homes = [];
  const { gladys } = await startIntegration(t, { cloud });
  const widget = await content(gladys);
  assert.deepEqual(validateWidgetContent(widget), []);
  assert.match(widget.components[0].text.es, /Descubrimiento/);
});

test('the buttons close and open the valve and start a leak test', async (t) => {
  const { gladys, cloud } = await startIntegration(t);
  const close = await gladys.fake.widgetAction(WATER_OVERVIEW_WIDGET, 'close_valve', {
    device: VALVE,
  });
  assert.equal(close.success, true);
  assert.equal(close.data.message.en, 'Closing the water valve…');
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Close');

  await gladys.fake.widgetAction(WATER_OVERVIEW_WIDGET, 'open_valve', { device: VALVE });
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'Open');

  const leakTest = await gladys.fake.widgetAction(WATER_OVERVIEW_WIDGET, 'leak_test', {
    device: VALVE,
  });
  assert.match(leakTest.data.message.fr, /Test de fuite lancé/);
  assert.equal(cloud.states[VALVE_ID].sov_status.v, 'LeakExp');

  const unknown = await gladys.fake.widgetAction(WATER_OVERVIEW_WIDGET, 'explode', {
    device: VALVE,
  });
  assert.equal(unknown.success, false);
});

test('every read nudges the widget', async (t) => {
  const { gladys } = await startIntegration(t);
  assert.ok(gladys.fake.widgetRefreshes.includes(WATER_OVERVIEW_WIDGET));
});
