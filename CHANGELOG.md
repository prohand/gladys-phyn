# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no
  longer stops the integration.

## [1.1.0] - 2026-12-11

### Added

- First version of the Phyn integration, created from the Gladys JavaScript template.
- Phyn account login (AWS Cognito SRP, no extra dependency) and Phyn cloud client.
- Phyn Plus shutoff valves (PP1, PP2): water valve, away mode and auto shutoff control; leak alert, flow rate, water pressure, water temperature, water used today and water meter.
- Phyn Smart Water Sensor (PW1): water detected, temperature, humidity and battery.
- Scene triggers: Phyn alert received, Phyn device online/offline, Phyn leak test completed.
- Scene actions: open or close the valve, set the away mode, run a leak test, refresh now.
- Dashboard widget "Phyn water overview", with close/open valve and leak test buttons.
- "Test the Phyn connection" button in the Configuration screen; cloud/unreachable badge per device.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The demo devices, the Open-Meteo weather example and their tests, from the template.

[Unreleased]: https://github.com/prohand/gladys-phyn/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-phyn/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-phyn/releases/tag/v1.1.0
