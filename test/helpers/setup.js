// Start the integration against the SDK's fake Gladys and the fake Phyn cloud.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { createCloud, fakeApiFactory } from './fakePhyn.js';

export const CREDENTIALS = { email: 'me@example.com', password: 'secret-password' };

export async function startIntegration(
  t,
  { config = CREDENTIALS, cloud = createCloud(), now } = {},
) {
  let clock = now ?? Date.UTC(2026, 11, 11, 12, 0, 0);
  const gladys = createFakeGladys({ config });
  const app = registerHandlers(gladys, { createApi: fakeApiFactory(cloud), now: () => clock });
  t.after(() => app.service.stop());
  await gladys.connect();
  return {
    gladys,
    cloud,
    service: app.service,
    tick: (ms) => (clock += ms),
    // The device as the user created it from the Discovery tab.
    created: (index = 0) => gladys.fake.discoveredDevices[index],
  };
}
