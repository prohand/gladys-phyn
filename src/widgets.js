// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the Phyn water overview.
//
// For a shutoff valve: live tiles (flow, pressure, temperature, water used
// today), a status list (valve, away mode, auto shutoff, alerts, connection,
// last leak test) and the buttons that matter in an emergency (close / open
// the valve) plus the leak test. For a water sensor: its readings and status.
// Texts in English, French, German and Spanish; the core picks the user's.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { blueprintForProduct, deviceExternalId } from './devices/index.js';
import { VALVE_FEATURES } from './devices/shutoffValve.js';
import { SENSOR_FEATURES } from './devices/waterSensor.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field (forever).
export const WATER_OVERVIEW_WIDGET = 'water_overview';

// Keys of the `button` actions the content declares.
export const WIDGET_ACTIONS = {
  CLOSE_VALVE: 'close_valve',
  OPEN_VALVE: 'open_valve',
  LEAK_TEST: 'leak_test',
};

const T = {
  noDevice: {
    en: 'No Phyn device yet: add your Phyn from the Discovery tab of the integration.',
    fr: "Aucun appareil Phyn pour l'instant : ajoutez votre Phyn depuis l'onglet Découverte de l'intégration.",
    de: 'Noch kein Phyn-Gerät: Fügen Sie Ihr Phyn über den Tab „Erkennung“ der Integration hinzu.',
    es: 'Aún no hay ningún dispositivo Phyn: añada su Phyn desde la pestaña Descubrimiento de la integración.',
  },
  notRead: {
    en: 'Waiting for the first reading from the Phyn cloud…',
    fr: 'En attente de la première lecture du cloud Phyn…',
    de: 'Warten auf die erste Abfrage der Phyn-Cloud…',
    es: 'Esperando la primera lectura de la nube Phyn…',
  },
  flow: { en: 'Flow', fr: 'Débit', de: 'Durchfluss', es: 'Caudal' },
  pressure: { en: 'Pressure', fr: 'Pression', de: 'Druck', es: 'Presión' },
  temperature: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  today: { en: 'Used today', fr: 'Conso. du jour', de: 'Heute', es: 'Consumo hoy' },
  humidity: { en: 'Humidity', fr: 'Humidité', de: 'Feuchtigkeit', es: 'Humedad' },
  battery: { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
  valve: { en: 'Water valve', fr: "Vanne d'eau", de: 'Wasserventil', es: 'Válvula de agua' },
  open: { en: 'Open', fr: 'Ouverte', de: 'Offen', es: 'Abierta' },
  closed: { en: 'Closed', fr: 'Fermée', de: 'Geschlossen', es: 'Cerrada' },
  moving: { en: 'Moving', fr: 'En mouvement', de: 'In Bewegung', es: 'En movimiento' },
  leakTestRunning: {
    en: 'Leak test running',
    fr: 'Test de fuite en cours',
    de: 'Lecktest läuft',
    es: 'Prueba de fugas en curso',
  },
  awayMode: { en: 'Away mode', fr: 'Mode absence', de: 'Abwesenheitsmodus', es: 'Modo ausencia' },
  autoShutoff: {
    en: 'Auto shutoff',
    fr: 'Coupure automatique',
    de: 'Automatische Absperrung',
    es: 'Corte automático',
  },
  on: { en: 'On', fr: 'Activé', de: 'Ein', es: 'Activado' },
  off: { en: 'Off', fr: 'Désactivé', de: 'Aus', es: 'Desactivado' },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  alerts: {
    en: 'Active alerts',
    fr: 'Alertes actives',
    de: 'Aktive Warnungen',
    es: 'Alertas activas',
  },
  none: { en: 'None', fr: 'Aucune', de: 'Keine', es: 'Ninguna' },
  water: { en: 'Water', fr: 'Eau', de: 'Wasser', es: 'Agua' },
  waterDetected: { en: 'Detected!', fr: 'Détectée !', de: 'Erkannt!', es: '¡Detectada!' },
  dry: { en: 'Dry', fr: 'Sec', de: 'Trocken', es: 'Seco' },
  connection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  lastLeakTest: {
    en: 'Last leak test',
    fr: 'Dernier test de fuite',
    de: 'Letzter Lecktest',
    es: 'Última prueba de fugas',
  },
  testOk: { en: 'No leak', fr: 'Aucune fuite', de: 'Kein Leck', es: 'Sin fugas' },
  testWarning: { en: 'Warning', fr: 'Avertissement', de: 'Warnung', es: 'Advertencia' },
  testLeak: { en: 'Leak found', fr: 'Fuite détectée', de: 'Leck gefunden', es: 'Fuga detectada' },
  closeValve: {
    en: 'Close valve',
    fr: 'Fermer la vanne',
    de: 'Ventil schließen',
    es: 'Cerrar válvula',
  },
  openValve: { en: 'Open valve', fr: 'Ouvrir la vanne', de: 'Ventil öffnen', es: 'Abrir válvula' },
  leakTest: { en: 'Leak test', fr: 'Test de fuite', de: 'Lecktest', es: 'Prueba de fugas' },
  valveClosing: {
    en: 'Closing the water valve…',
    fr: "Fermeture de la vanne d'eau…",
    de: 'Wasserventil wird geschlossen…',
    es: 'Cerrando la válvula de agua…',
  },
  valveOpening: {
    en: 'Opening the water valve…',
    fr: "Ouverture de la vanne d'eau…",
    de: 'Wasserventil wird geöffnet…',
    es: 'Abriendo la válvula de agua…',
  },
  leakTestStarted: {
    en: 'Leak test started: the valve closes for a few minutes.',
    fr: 'Test de fuite lancé : la vanne se ferme quelques minutes.',
    de: 'Lecktest gestartet: Das Ventil schließt für einige Minuten.',
    es: 'Prueba de fugas iniciada: la válvula se cierra unos minutos.',
  },
};

// Alert type -> label, for the status list.
const ALERT_LABELS = {
  battery: { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
  freeze_warn: { en: 'Freeze', fr: 'Gel', de: 'Frost', es: 'Helada' },
  high_humidity: { en: 'Humidity', fr: 'Humidité', de: 'Feuchtigkeit', es: 'Humedad' },
  low_humidity: { en: 'Humidity', fr: 'Humidité', de: 'Feuchtigkeit', es: 'Humedad' },
  humidity: { en: 'Humidity', fr: 'Humidité', de: 'Feuchtigkeit', es: 'Humedad' },
  high_pressure: { en: 'Pressure', fr: 'Pression', de: 'Druck', es: 'Presión' },
  leak: { en: 'Leak', fr: 'Fuite', de: 'Leck', es: 'Fuga' },
  pinhole_leak: { en: 'Pinhole leak', fr: 'Micro-fuite', de: 'Kleinstleck', es: 'Microfuga' },
  periodic_leak: {
    en: 'Recurring flow',
    fr: 'Écoulement récurrent',
    de: 'Wiederkehrender Fluss',
    es: 'Flujo recurrente',
  },
  offline_leak: {
    en: 'Offline shutoff',
    fr: 'Coupure hors ligne',
    de: 'Offline-Absperrung',
    es: 'Corte sin conexión',
  },
  temperature: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  low_temperature: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  water_detected: { en: 'Water', fr: 'Eau', de: 'Wasser', es: 'Agua' },
};

const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Join several multi-language labels into one ("Leak, Pressure").
function joinLabels(labels) {
  return Object.fromEntries(
    LANGUAGES.map((lang) => [
      lang,
      labels
        .map((label) => label[lang])
        .join(', ')
        .slice(0, 40),
    ]),
  );
}

const onOff = (value) =>
  value === null || value === undefined
    ? { value: T.unknown, color: WIDGET_COLORS.NEUTRAL }
    : { value: value ? T.on : T.off, color: value ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL };

function valveStatus(snapshot) {
  if (snapshot.leakTestRunning) {
    return { value: T.leakTestRunning, color: WIDGET_COLORS.INFO };
  }
  if (snapshot.valveOpen === true) {
    return { value: T.open, color: WIDGET_COLORS.SUCCESS };
  }
  if (snapshot.valveOpen === false) {
    return { value: T.closed, color: WIDGET_COLORS.WARNING };
  }
  return { value: T.moving, color: WIDGET_COLORS.NEUTRAL };
}

function alertsStatus(activeAlerts) {
  const types = Object.entries(activeAlerts ?? {})
    .filter(([, count]) => count > 0)
    .map(([type]) => type);
  if (types.length === 0) {
    return { value: T.none, color: WIDGET_COLORS.SUCCESS };
  }
  const labels = [
    ...new Set(
      types.map((type) => ALERT_LABELS[type] ?? { en: type, fr: type, de: type, es: type }),
    ),
  ];
  return { value: joinLabels(labels), color: WIDGET_COLORS.DANGER };
}

function connectionStatus(snapshot) {
  return snapshot.online
    ? { value: T.online, color: WIDGET_COLORS.SUCCESS }
    : { value: T.offline, color: WIDGET_COLORS.DANGER };
}

function leakTestStatus(test) {
  if (!test) {
    return { value: T.unknown, color: WIDGET_COLORS.NEUTRAL };
  }
  if (test.result === 'leak') {
    return { value: T.testLeak, color: WIDGET_COLORS.DANGER };
  }
  if (test.result === 'warning') {
    return { value: T.testWarning, color: WIDGET_COLORS.WARNING };
  }
  return { value: T.testOk, color: WIDGET_COLORS.SUCCESS };
}

/** The Phyn device the widget shows: the chosen one, else the first valve, else the first device. */
function pickDevice(service, settings) {
  if (settings?.device) {
    const chosen = service.findDevice(settings.device);
    if (chosen) {
      return chosen;
    }
  }
  return (
    service.devices.find((info) => blueprintForProduct(info.productCode).hasValve) ??
    service.devices[0]
  );
}

function valveContent(gladys, service, info) {
  const ids = gladys.externalIds(blueprintForProduct(info.productCode).key, info.id);
  const snapshot = service.snapshotOf(info);
  const device = deviceExternalId(gladys, info);
  const components = [
    { type: 'text', variant: 'heading', text: info.name.slice(0, 40) },
    // Device-bound tiles: live, they follow the published states.
    {
      type: 'value',
      label: T.flow,
      icon: 'droplet',
      device_feature: ids.feature(VALVE_FEATURES.FLOW),
    },
    {
      type: 'value',
      label: T.pressure,
      icon: 'activity',
      device_feature: ids.feature(VALVE_FEATURES.PRESSURE),
    },
    {
      type: 'value',
      label: T.temperature,
      icon: 'thermometer',
      device_feature: ids.feature(VALVE_FEATURES.TEMPERATURE),
    },
    {
      type: 'value',
      label: T.today,
      icon: 'bar-chart-2',
      device_feature: ids.feature(VALVE_FEATURES.CONSUMPTION_TODAY),
    },
  ];
  if (!snapshot) {
    components.push({ type: 'text', variant: 'caption', text: T.notRead });
    return components;
  }
  components.push({
    type: 'status',
    items: [
      { label: T.valve, icon: 'shield', ...valveStatus(snapshot) },
      { label: T.alerts, icon: 'alert-triangle', ...alertsStatus(snapshot.activeAlerts) },
      { label: T.awayMode, icon: 'briefcase', ...onOff(snapshot.awayMode) },
      { label: T.autoShutoff, icon: 'power', ...onOff(snapshot.autoShutoff) },
      { label: T.lastLeakTest, icon: 'search', ...leakTestStatus(snapshot.latestLeakTest) },
      { label: T.connection, icon: 'wifi', ...connectionStatus(snapshot) },
    ],
  });
  // The button that matters now: close when open (or unknown), open when closed.
  if (snapshot.valveOpen === false) {
    components.push({
      type: 'button',
      label: T.openValve,
      icon: 'play',
      style: 'primary',
      action: { key: WIDGET_ACTIONS.OPEN_VALVE, params: { device }, confirm: true },
    });
  } else {
    components.push({
      type: 'button',
      label: T.closeValve,
      icon: 'x-octagon',
      style: 'danger',
      action: { key: WIDGET_ACTIONS.CLOSE_VALVE, params: { device }, confirm: true },
    });
  }
  if (!snapshot.leakTestRunning) {
    components.push({
      type: 'button',
      label: T.leakTest,
      icon: 'search',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.LEAK_TEST, params: { device }, confirm: true },
    });
  }
  return components;
}

function sensorContent(gladys, service, info) {
  const ids = gladys.externalIds(blueprintForProduct(info.productCode).key, info.id);
  const snapshot = service.snapshotOf(info);
  const components = [
    { type: 'text', variant: 'heading', text: info.name.slice(0, 40) },
    {
      type: 'value',
      label: T.temperature,
      icon: 'thermometer',
      device_feature: ids.feature(SENSOR_FEATURES.TEMPERATURE),
    },
    {
      type: 'value',
      label: T.humidity,
      icon: 'cloud-drizzle',
      device_feature: ids.feature(SENSOR_FEATURES.HUMIDITY),
    },
    {
      type: 'value',
      label: T.battery,
      icon: 'battery',
      device_feature: ids.feature(SENSOR_FEATURES.BATTERY),
    },
  ];
  if (!snapshot) {
    components.push({ type: 'text', variant: 'caption', text: T.notRead });
    return components;
  }
  components.push({
    type: 'status',
    items: [
      {
        label: T.water,
        icon: 'droplet',
        ...(snapshot.waterDetected
          ? { value: T.waterDetected, color: WIDGET_COLORS.DANGER }
          : { value: T.dry, color: WIDGET_COLORS.SUCCESS }),
      },
      { label: T.alerts, icon: 'alert-triangle', ...alertsStatus(snapshot.activeAlerts) },
      { label: T.connection, icon: 'wifi', ...connectionStatus(snapshot) },
    ],
  });
  return components;
}

export const WIDGETS = {
  [WATER_OVERVIEW_WIDGET]: {
    async get(gladys, { settings, service }) {
      logger.debug(`onWidgetGet <- ${WATER_OVERVIEW_WIDGET}`);
      const info = pickDevice(service, settings);
      if (!info) {
        return {
          ttl_seconds: 300,
          components: [{ type: 'text', variant: 'body', text: T.noDevice }],
        };
      }
      const components = blueprintForProduct(info.productCode).hasValve
        ? valveContent(gladys, service, info)
        : sensorContent(gladys, service, info);
      // The computed rows follow the refreshes, which nudge the widget: the
      // TTL is only a safety net.
      return { ttl_seconds: Math.max(60, service.config?.poll_frequency ?? 60), components };
    },

    // `params.device` comes from the content above (never user input).
    async action(gladys, { actionKey, params, service }) {
      logger.info(`onWidgetAction <- ${WATER_OVERVIEW_WIDGET}.${actionKey}`);
      switch (actionKey) {
        case WIDGET_ACTIONS.CLOSE_VALVE:
          await service.setValve(params.device, false);
          return T.valveClosing;
        case WIDGET_ACTIONS.OPEN_VALVE:
          await service.setValve(params.device, true);
          return T.valveOpening;
        case WIDGET_ACTIONS.LEAK_TEST:
          await service.runLeakTest(params.device, false);
          return T.leakTestStarted;
        default:
          // Throwing acks the action as failed: the message reaches the user.
          throw new Error(`Unknown widget action: ${actionKey}`);
      }
    },
  },
};

/** Ask the core to re-pull every widget now (after a refresh or a config change). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
