// -----------------------------------------------------------------------------
// SDK wiring: every Gladys handler of the integration, registered on the
// client given (the real one in index.js, the SDK's fake Gladys in the tests).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './config.js';
import { PhynAuthError } from './phyn/cognito.js';
import { SCENE_ACTIONS } from './scenes.js';
import { PhynService } from './service.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

const MESSAGES = {
  missingCredentials: {
    en: 'Enter the e-mail and password of your Phyn account.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte Phyn.',
    de: 'Geben Sie die E-Mail-Adresse und das Passwort Ihres Phyn-Kontos ein.',
    es: 'Introduzca el correo electrónico y la contraseña de su cuenta Phyn.',
  },
  authFailed: {
    en: 'Phyn refused the login: check the e-mail and password.',
    fr: 'Phyn a refusé la connexion : vérifiez l’e-mail et le mot de passe.',
    de: 'Phyn hat die Anmeldung abgelehnt: Prüfen Sie E-Mail und Passwort.',
    es: 'Phyn rechazó el inicio de sesión: compruebe el correo y la contraseña.',
  },
  unreachable: {
    en: 'The Phyn cloud cannot be reached for now, retrying.',
    fr: 'Le cloud Phyn est injoignable pour le moment, nouvel essai en cours.',
    de: 'Die Phyn-Cloud ist derzeit nicht erreichbar, neuer Versuch läuft.',
    es: 'La nube Phyn no está disponible por ahora, reintentando.',
  },
};

/** The message of the `test_connection` action, in the four languages. */
function connectedMessage(devices, homes) {
  return {
    en: `Connected to Phyn: ${devices} device(s) found in ${homes} home(s).`,
    fr: `Connecté à Phyn : ${devices} appareil(s) trouvé(s) dans ${homes} logement(s).`,
    de: `Mit Phyn verbunden: ${devices} Gerät(e) in ${homes} Zuhause gefunden.`,
    es: `Conectado a Phyn: ${devices} dispositivo(s) encontrado(s) en ${homes} hogar(es).`,
  };
}

/**
 * Register the handlers on `gladys`. Returns `{ service }`, the Phyn service
 * (the tests drive it; index.js stops it on shutdown).
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options]  `createApi` and `now`, injected by the tests
 */
export function registerHandlers(gladys, options = {}) {
  const service = new PhynService({ gladys, ...options });

  // Reflect the outcome of a read in the Configuration screen.
  async function reportStatus(err) {
    if (!err) {
      await gladys.setConnectionStatus(true);
      return;
    }
    const message = err instanceof PhynAuthError ? MESSAGES.authFailed : MESSAGES.unreachable;
    await gladys.setConnectionStatus(false, message);
  }

  // Log in, list the devices, publish them, read them once, start the loop.
  async function startService() {
    service.stop();
    if (!hasCredentials(service.config)) {
      await gladys.setConnectionStatus(false, MESSAGES.missingCredentials);
      await gladys.publishDiscoveredDevices([]);
      return;
    }
    try {
      await service.discover();
      await gladys.publishDiscoveredDevices(service.discoveredDevices());
      await service.refresh();
      await reportStatus(null);
    } catch (err) {
      logger.warn(`Phyn start failed: ${err.message}`);
      await reportStatus(err);
    }
    refreshWidgets(gladys);
    // The loop also retries a failed start: a transient outage heals itself.
    service.start((err) => {
      reportStatus(err).catch(() => {});
      refreshWidgets(gladys);
    });
  }

  // --- Discovery: Gladys asks for the list of devices ------------------------
  gladys.onScanRequest(async () => {
    if (!hasCredentials(service.config)) {
      await gladys.publishDiscoveredDevices([]);
      return;
    }
    await service.discover();
    await gladys.publishDiscoveredDevices(service.discoveredDevices());
  });

  // --- Command: the valve, the away mode or the auto shutoff -----------------
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await service.setValue(device, feature, value);
    refreshWidgets(gladys);
  });

  // --- Manifest action: Configuration screen button --------------------------
  gladys.onAction('test_connection', async () => {
    if (!hasCredentials(service.config)) {
      return MESSAGES.missingCredentials;
    }
    await service.requireApi().login();
    const homes = await service.requireApi().getHomes();
    const devices = await service.discover();
    await gladys.publishDiscoveredDevices(service.discoveredDevices());
    await gladys.setConnectionStatus(true);
    return connectedMessage(devices.length, homes.length);
  });

  // --- Scene actions ----------------------------------------------------------
  for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(actionKey, async (fields) => {
      const outputs = await handler(service, { fields });
      refreshWidgets(gladys);
      return outputs;
    });
  }

  // --- Dashboard widgets ------------------------------------------------------
  for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, service }));
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, service }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    service.configure(normalizeConfig(newConfig));
    await startService();
  });

  // --- Connection lifecycle ---------------------------------------------------
  // Nobody awaits this listener: an error escaping it would stop the container.
  // When Gladys refuses the read, the SDK still holds the configuration it read
  // just before emitting 'connected'.
  const onConnected = async () => {
    service.configure(normalizeConfig(await gladys.getConfig().catch(() => gladys.config)));
    await startService();
  };
  gladys.on('connected', () =>
    onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
  );

  gladys.on('disconnected', () => {
    service.stop();
  });

  return { service };
}
