# Phyn

Steuern Sie Ihre **intelligente Phyn-Wasserabsperrung** aus Gladys: Sperren Sie das Wasser des Hauses ab, verfolgen Sie Durchfluss, Druck und Tagesverbrauch und reagieren Sie in Ihren Szenen auf Phyn-Leckwarnungen.

## Unterstützte Geräte

| Produkt                                | In Gladys                                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Phyn Plus** Absperrventil (PP1, PP2) | Wasserventil (offen/geschlossen), Abwesenheitsmodus, automatische Absperrung, Leckwarnung, Durchfluss, Wasserdruck, Wassertemperatur, Tagesverbrauch, Wasserzähler |
| **Phyn Smart Water Sensor** (PW1)      | Wasser erkannt, Temperatur, Feuchtigkeit, Batterie                                                                                                                 |

Der Phyn Smart Water Assistant (PC1, nur Überwachung) wird noch nicht unterstützt.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Phyn** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container startet: Die Integration erscheint in der Liste.

## Konfiguration

Phyn-Geräte sind nur über die **Phyn-Cloud** erreichbar (es gibt keine lokale API): Eine Internetverbindung ist erforderlich.

1. Öffnen Sie den Tab **Konfiguration** der Integration.
2. Geben Sie die **E-Mail-Adresse** und das **Passwort** des Kontos ein, das Sie in der Phyn-App verwenden. Konten mit Zwei-Faktor-Bestätigung werden nicht unterstützt.
3. Wählen Sie die **Einheiten**: °C und bar oder °F und psi. Volumen werden immer in Litern (Tagesverbrauch) und Kubikmetern (Wasserzähler) angegeben, da Gladys keine Gallonen kennt. Die Einheiten gelten für danach hinzugefügte Geräte.
4. Ändern Sie bei Bedarf das **Aktualisierungsintervall** (standardmäßig eine Minute, wie die Phyn-App).
5. Speichern Sie und klicken Sie auf **Phyn-Verbindung testen**: Die Meldung zeigt, wie viele Geräte gefunden wurden.
6. Öffnen Sie den Tab **Erkennung** und fügen Sie Ihre Phyn-Geräte hinzu.

Der Verbindungsstatus im Konfigurationsbildschirm wird rot, wenn Phyn die Anmeldung ablehnt (E-Mail oder Passwort in der App geändert) oder nicht erreichbar ist. Jedes Gerät zeigt außerdem ein Abzeichen **Cloud** oder **nicht erreichbar**, wenn Phyn es als offline meldet.

## Verwendung

- **Wasserventil**: `1` = offen (Wasser fließt), `0` = geschlossen. Das Schließen sperrt das Wasser des ganzen Hauses ab.
- **Abwesenheitsmodus**: Phyn reagiert viel empfindlicher auf jede Wassernutzung, wenn niemand zu Hause ist.
- **Automatische Absperrung**: Phyn schließt das Ventil selbst, wenn es ein größeres Leck erkennt.
- **Leckwarnung**: `1`, solange in der Phyn-App eine Leckwarnung (Leck, Kleinstleck, wiederkehrender Fluss, Offline-Absperrung) offen ist.

## Szenen und Dashboards

**Szenenauslöser**

- **Phyn-Warnung empfangen**: eine neue Phyn-Warnung (Leck, Frostgefahr, hoher Druck, Wasser erkannt, schwache Batterie…). Filtern Sie nach Gerät und Warnungstyp; die Szene erhält `alert_type`, `message` und `device_name`.
- **Phyn-Gerät online/offline**: Ein Gerät hat die Verbindung zur Phyn-Cloud verloren oder wiedererlangt (`status`: `offline` oder `online`).
- **Phyn-Lecktest abgeschlossen**: Ein Lecktest ist beendet; filtern Sie nach dem Ergebnis (`ok`, `warning`, `leak`).

**Szenenaktionen**

- **Phyn-Ventil öffnen oder schließen**: zum Beispiel das Wasser absperren, wenn ein Wassermelder einer anderen Marke Wasser erkennt. Ausgabe: `valve_open`.
- **Phyn-Abwesenheitsmodus einstellen**: einschalten, wenn die Alarmanlage scharf geschaltet ist. Ausgabe: `away_mode`.
- **Phyn-Lecktest starten**: schließt das Ventil einige Minuten, um ein verstecktes Leck zu finden, am besten nachts. Ausgabe: `started`.
- **Phyn jetzt aktualisieren**: liest alle Geräte sofort. Ausgaben: `devices`, `active_alerts`, `leaks`.

**Dashboard-Widget**

Das Widget **Phyn-Wasserübersicht** zeigt live Durchfluss, Druck, Temperatur und Tagesverbrauch, den Ventilzustand, offene Warnungen, Abwesenheitsmodus, automatische Absperrung, den letzten Lecktest und die Verbindung, mit einer Taste **Ventil schließen** (oder **Ventil öffnen**) und einer Taste **Lecktest**. Beide fragen nach einer Bestätigung. Wählen Sie das Gerät in den Widget-Einstellungen oder lassen Sie das Feld leer, um das erste Ventil anzuzeigen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-phyn/issues).

Diese Integration ist nicht mit Phyn LLC verbunden. Sie nutzt dieselbe Cloud-API wie die Phyn-App, die Phyn ohne Vorankündigung ändern kann.
