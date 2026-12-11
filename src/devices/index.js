// -----------------------------------------------------------------------------
// Device registry: one blueprint per kind of Phyn product.
//
// Each blueprint exposes:
//   - key                         : device type, part of the external ids
//   - productCodes                : Phyn product codes it handles
//   - model                       : default device name
//   - hasValve                    : true when it carries a shutoff valve
//   - buildDevice(gladys, info, config): the discovery payload. Every feature
//     carries `name`, `min`, `max`, `read_only` and `has_feedback`
//   - read(api, info, context)    : fetch a snapshot from the Phyn cloud
//   - states(gladys, info, snapshot, config): the Gladys states of a snapshot
//   - setValue(api, info, featureKey, value): run a Gladys command
//
// `info` describes one Phyn device: `{ id, productCode, homeId, homeName, name }`.
// -----------------------------------------------------------------------------

import { shutoffValve } from './shutoffValve.js';
import { waterSensor } from './waterSensor.js';

export const DEVICE_BLUEPRINTS = [shutoffValve, waterSensor];

/** The blueprint handling a Phyn product code, or undefined (unsupported). */
export function blueprintForProduct(productCode) {
  return DEVICE_BLUEPRINTS.find((bp) => bp.productCodes.includes(productCode));
}

/** Gladys external id of a Phyn device. */
export function deviceExternalId(gladys, info) {
  return gladys.externalIds(blueprintForProduct(info.productCode).key, info.id).device;
}

/**
 * The feature key of a feature external id (`<device external id>:<key>`),
 * or null when it does not belong to this device.
 */
export function featureKeyOf(deviceExternalIdValue, featureExternalId) {
  const prefix = `${deviceExternalIdValue}:`;
  return featureExternalId?.startsWith(prefix) ? featureExternalId.slice(prefix.length) : null;
}

/** Discovery payload of a list of Phyn devices. */
export function buildDiscoveredDevices(gladys, infos, config) {
  return infos.map((info) =>
    blueprintForProduct(info.productCode).buildDevice(gladys, info, config),
  );
}

/**
 * Phyn devices of the account, from the `/homes` answer, keeping the
 * supported products only. Names get the home name when there are several
 * homes, so two "Phyn Plus" stay apart.
 */
export function devicesFromHomes(homes) {
  const multiHome = homes.length > 1;
  const infos = [];
  for (const home of homes) {
    const entries = Array.isArray(home?.devices) ? home.devices : [];
    for (const entry of entries) {
      const blueprint = blueprintForProduct(entry?.product_code);
      if (!blueprint || !entry.device_id) {
        continue;
      }
      const baseName = entry.name || entry.device_name || blueprint.model;
      infos.push({
        id: String(entry.device_id),
        productCode: entry.product_code,
        homeId: String(home.id),
        homeName: home.name ?? '',
        name: multiHome && home.name ? `${baseName} - ${home.name}` : baseName,
      });
    }
  }
  return infos;
}
