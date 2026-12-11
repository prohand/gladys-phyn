# Phyn

Control your Phyn smart water shutoff from Gladys: valve, away mode, auto shutoff, leak alerts, flow, pressure, temperature and water usage, through the Phyn cloud.

_Pilotez votre coupure d'eau Phyn depuis Gladys._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-phyn/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Phyn** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Supported devices

- Phyn Plus smart water shutoff (PP1, PP2)
- Phyn Smart Water Sensor (PW1)

Phyn has no local API: the integration uses the Phyn cloud, like the Phyn app and the [Home Assistant integration](https://github.com/jordanruthe/homeassistant-phyn) it is modelled on.

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-phyn · Open in a codespace: https://codespaces.new/prohand/gladys-phyn

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-phyn:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
