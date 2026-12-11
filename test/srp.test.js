import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cognitoTimestamp, createSrpSession, padHex } from '../src/phyn/srp.js';

// Computed independently (Python, standard library only) from the algorithm
// of pycognito's aws_srp, the library behind the Home Assistant integration.
const vector = JSON.parse(
  readFileSync(new URL('./fixtures/srp-vector.json', import.meta.url), 'utf8'),
);

test('SRP_A and the password signature match the reference implementation', () => {
  const session = createSrpSession({ poolId: vector.poolId, smallA: BigInt(`0x${vector.smallA}`) });
  assert.equal(session.srpA, vector.srpA);
  const responses = session.passwordVerifier({
    userId: vector.userId,
    password: vector.password,
    srpB: vector.srpB,
    salt: vector.salt,
    secretBlock: vector.secretBlock,
    timestamp: vector.timestamp,
  });
  assert.equal(responses.PASSWORD_CLAIM_SIGNATURE, vector.signature);
  assert.equal(responses.PASSWORD_CLAIM_SECRET_BLOCK, vector.secretBlock);
  assert.equal(responses.TIMESTAMP, vector.timestamp);
});

test('a wrong password gives another signature', () => {
  const session = createSrpSession({ poolId: vector.poolId, smallA: BigInt(`0x${vector.smallA}`) });
  const responses = session.passwordVerifier({
    ...vector,
    password: 'wrong',
    timestamp: vector.timestamp,
  });
  assert.notEqual(responses.PASSWORD_CLAIM_SIGNATURE, vector.signature);
});

test('a random session draws a new A every time', () => {
  const a = createSrpSession({ poolId: vector.poolId });
  const b = createSrpSession({ poolId: vector.poolId });
  assert.notEqual(a.srpA, b.srpA);
});

test('the server B is checked', () => {
  const session = createSrpSession({ poolId: vector.poolId });
  assert.throws(() => session.passwordVerifier({ ...vector, srpB: '0' }), /invalid server B/);
});

test('padHex pads like Cognito hashes', () => {
  assert.equal(padHex(0xabcn), '0abc');
  assert.equal(padHex(0x8fn), '008f');
  assert.equal(padHex(0x7fn), '7f');
  assert.equal(padHex('f00d'), '00f00d');
});

test('the Cognito timestamp does not pad the day', () => {
  assert.equal(
    cognitoTimestamp(new Date(Date.UTC(2026, 11, 4, 8, 5, 9))),
    'Fri Dec 4 08:05:09 UTC 2026',
  );
  assert.equal(
    cognitoTimestamp(new Date(Date.UTC(2027, 0, 17, 23, 0, 0))),
    'Sun Jan 17 23:00:00 UTC 2027',
  );
});
