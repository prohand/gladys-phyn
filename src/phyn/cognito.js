// -----------------------------------------------------------------------------
// Phyn account login (AWS Cognito, region us-east-1).
//
// Plain JSON calls to the public Cognito endpoint (no AWS signature needed for
// InitiateAuth / RespondToAuthChallenge): USER_SRP_AUTH for the first login,
// then REFRESH_TOKEN_AUTH until the refresh token expires, then SRP again.
// Tokens stay in memory only: the password is in the Gladys config, and a
// restart simply logs in again.
// -----------------------------------------------------------------------------

import { createSrpSession } from './srp.js';

// Public identifiers of the Phyn mobile app pool (the same ones the Home
// Assistant integration uses): not secrets.
export const COGNITO_REGION = 'us-east-1';
export const COGNITO_POOL_ID = 'us-east-1_UAv6IUsyh';
export const COGNITO_CLIENT_ID = '5q2m8ti0urmepg4lup8q0ptldq';
const COGNITO_URL = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/`;

// Renew a little before the real expiry, so a request never leaves with a
// token that dies on the way.
const EXPIRY_MARGIN_MS = 60_000;
const REQUEST_TIMEOUT_MS = 15_000;

/** The account refused the credentials: retrying will not help. */
export class PhynAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PhynAuthError';
  }
}

/** Phyn or Cognito could not be reached, or answered an error: transient. */
export class PhynRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'PhynRequestError';
    this.status = status;
  }
}

// Cognito error types that mean "wrong credentials / account issue".
const AUTH_ERROR_TYPES = new Set([
  'NotAuthorizedException',
  'UserNotFoundException',
  'UserNotConfirmedException',
  'PasswordResetRequiredException',
]);

export class CognitoAuth {
  /**
   * @param {object} options
   * @param {string} options.username  Phyn account e-mail
   * @param {string} options.password
   * @param {typeof fetch} [options.fetch]  injectable for the tests
   * @param {() => number} [options.now]
   */
  constructor({ username, password, fetch = globalThis.fetch, now = Date.now }) {
    this.username = username;
    this.password = password;
    this.fetch = fetch;
    this.now = now;
    this.accessToken = null;
    this.idToken = null;
    this.refreshToken = null;
    this.expiresAt = 0;
  }

  async call(target, body) {
    let response;
    try {
      response = await this.fetch(COGNITO_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new PhynRequestError(`Could not reach the Phyn login service (${err.message})`);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // "__type" looks like "NotAuthorizedException" (sometimes prefixed).
      const type = String(data.__type ?? '')
        .split('#')
        .pop();
      if (AUTH_ERROR_TYPES.has(type)) {
        throw new PhynAuthError(data.message || 'Incorrect Phyn e-mail or password');
      }
      throw new PhynRequestError(
        `Phyn login service error ${response.status}${type ? ` (${type})` : ''}`,
        response.status,
      );
    }
    return data;
  }

  applyResult(result) {
    if (!result?.AccessToken) {
      throw new PhynRequestError('Phyn login answered without a token');
    }
    this.accessToken = result.AccessToken;
    this.idToken = result.IdToken ?? this.idToken;
    // REFRESH_TOKEN_AUTH does not return a new refresh token: keep ours.
    this.refreshToken = result.RefreshToken ?? this.refreshToken;
    this.expiresAt = this.now() + Number(result.ExpiresIn ?? 3600) * 1000;
  }

  /** Full SRP login with the e-mail and password. */
  async login() {
    if (!this.username || !this.password) {
      throw new PhynAuthError('The Phyn e-mail and password are not configured');
    }
    const srp = createSrpSession({ poolId: COGNITO_POOL_ID });
    const init = await this.call('InitiateAuth', {
      AuthFlow: 'USER_SRP_AUTH',
      ClientId: COGNITO_CLIENT_ID,
      AuthParameters: { USERNAME: this.username, SRP_A: srp.srpA },
    });
    if (init.ChallengeName !== 'PASSWORD_VERIFIER') {
      throw new PhynAuthError(`Unsupported Phyn login challenge: ${init.ChallengeName}`);
    }
    const params = init.ChallengeParameters ?? {};
    const responses = srp.passwordVerifier({
      userId: params.USER_ID_FOR_SRP,
      password: this.password,
      srpB: params.SRP_B,
      salt: params.SALT,
      secretBlock: params.SECRET_BLOCK,
    });
    responses.USERNAME = params.USERNAME ?? this.username;
    const answer = await this.call('RespondToAuthChallenge', {
      ChallengeName: 'PASSWORD_VERIFIER',
      ClientId: COGNITO_CLIENT_ID,
      ChallengeResponses: responses,
      Session: init.Session,
    });
    if (answer.ChallengeName) {
      // MFA or a forced password change: to be done in the Phyn app first.
      throw new PhynAuthError(`Unsupported Phyn login challenge: ${answer.ChallengeName}`);
    }
    this.applyResult(answer.AuthenticationResult);
  }

  /** Renew the access token, through the refresh token when we have one. */
  async authenticate() {
    if (this.refreshToken) {
      try {
        const answer = await this.call('InitiateAuth', {
          AuthFlow: 'REFRESH_TOKEN_AUTH',
          ClientId: COGNITO_CLIENT_ID,
          AuthParameters: { REFRESH_TOKEN: this.refreshToken },
        });
        this.applyResult(answer.AuthenticationResult);
        return;
      } catch (err) {
        if (!(err instanceof PhynAuthError)) {
          throw err; // network: the full login would fail the same way
        }
        this.refreshToken = null; // expired or revoked: log in again
      }
    }
    await this.login();
  }

  /** A valid access token, renewed when needed. */
  async getAccessToken() {
    if (!this.accessToken || this.now() >= this.expiresAt - EXPIRY_MARGIN_MS) {
      await this.authenticate();
    }
    return this.accessToken;
  }

  /** Forget the access token (the API refused it): the next call renews it. */
  invalidate() {
    this.accessToken = null;
  }
}
