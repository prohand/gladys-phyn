// -----------------------------------------------------------------------------
// AWS Cognito SRP (Secure Remote Password) client math.
//
// Phyn accounts live in an AWS Cognito user pool that only accepts the
// USER_SRP_AUTH flow: the password never leaves the container, only a proof
// computed from it. This is a dependency-free port of the client side used by
// the official AWS SDKs (amazon-cognito-identity-js AuthenticationHelper, and
// pycognito's aws_srp used by the Home Assistant integration), on BigInt and
// node:crypto. Every byte-level quirk below (hex padding, the "Caldera" HKDF
// info, the timestamp format) is what Cognito checks: do not "clean it up".
// -----------------------------------------------------------------------------

import { createHash, createHmac, randomBytes } from 'node:crypto';

// RFC 5054 3072-bit group, the one Cognito uses.
const N_HEX =
  'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DD' +
  'EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED' +
  'EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F' +
  '83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B' +
  'E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA0510' +
  '15728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7' +
  'ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200C' +
  'BBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF';
const N = BigInt(`0x${N_HEX}`);
const G = 2n;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const sha256Hex = (buffer) => createHash('sha256').update(buffer).digest('hex');
const hexHash = (hex) => sha256Hex(Buffer.from(hex, 'hex'));
const toHex = (n) => n.toString(16);
const fromHex = (hex) => BigInt(`0x${hex}`);

/**
 * Hex of a number (or a hex string), padded the way Cognito hashes it: even
 * length, and a leading 00 when the first nibble has its high bit set (so the
 * value never reads as negative in two's complement).
 */
export function padHex(value) {
  let hex = typeof value === 'string' ? value : toHex(value);
  if (hex.length % 2 === 1) {
    hex = `0${hex}`;
  } else if ('89abcdefABCDEF'.includes(hex[0])) {
    hex = `00${hex}`;
  }
  return hex;
}

function modPow(base, exponent, modulus) {
  let result = 1n;
  let b = ((base % modulus) + modulus) % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) {
      result = (result * b) % modulus;
    }
    e >>= 1n;
    b = (b * b) % modulus;
  }
  return result;
}

const K = fromHex(hexHash(`00${N_HEX}0${toHex(G)}`));

/**
 * Cognito's timestamp: "Fri Dec 4 08:05:09 UTC 2026", English names, UTC,
 * day of month NOT zero-padded.
 */
export function cognitoTimestamp(date = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return (
    `${WEEKDAYS[date.getUTCDay()]} ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()} ` +
    `${two(date.getUTCHours())}:${two(date.getUTCMinutes())}:${two(date.getUTCSeconds())} ` +
    `UTC ${date.getUTCFullYear()}`
  );
}

/**
 * One SRP session: generate `a` / `A`, then answer the PASSWORD_VERIFIER
 * challenge. `smallA` is only injectable for the tests (known vectors).
 */
export function createSrpSession({ poolId, smallA } = {}) {
  const poolName = poolId.split('_')[1];
  const a = smallA ?? fromHex(randomBytes(128).toString('hex')) % N;
  const A = modPow(G, a, N);
  if (A % N === 0n) {
    throw new Error('SRP safety check failed');
  }

  return {
    /** SRP_A, sent with the InitiateAuth request. */
    srpA: toHex(A),

    /**
     * The ChallengeResponses of the PASSWORD_VERIFIER challenge.
     * @param {object} params  { userId, password, srpB, salt, secretBlock, timestamp? }
     */
    passwordVerifier({
      userId,
      password,
      srpB,
      salt,
      secretBlock,
      timestamp = cognitoTimestamp(),
    }) {
      const B = fromHex(srpB);
      if (B % N === 0n) {
        throw new Error('SRP safety check failed: invalid server B');
      }
      const u = fromHex(hexHash(padHex(A) + padHex(B)));
      if (u === 0n) {
        throw new Error('SRP safety check failed: u is zero');
      }
      const identityHash = sha256Hex(Buffer.from(`${poolName}${userId}:${password}`, 'utf8'));
      const x = fromHex(hexHash(padHex(salt) + identityHash));
      const S = modPow(B - K * modPow(G, x, N), a + u * x, N);

      // HKDF (one block), info "Caldera Derived Key" + 0x01, 16 bytes kept.
      const prk = createHmac('sha256', Buffer.from(padHex(toHex(u)), 'hex'))
        .update(Buffer.from(padHex(S), 'hex'))
        .digest();
      const key = createHmac('sha256', prk)
        .update(Buffer.concat([Buffer.from('Caldera Derived Key', 'utf8'), Buffer.from([1])]))
        .digest()
        .subarray(0, 16);

      const signature = createHmac('sha256', key)
        .update(
          Buffer.concat([
            Buffer.from(poolName, 'utf8'),
            Buffer.from(userId, 'utf8'),
            Buffer.from(secretBlock, 'base64'),
            Buffer.from(timestamp, 'utf8'),
          ]),
        )
        .digest('base64');

      return {
        TIMESTAMP: timestamp,
        USERNAME: userId,
        PASSWORD_CLAIM_SECRET_BLOCK: secretBlock,
        PASSWORD_CLAIM_SIGNATURE: signature,
      };
    },
  };
}
