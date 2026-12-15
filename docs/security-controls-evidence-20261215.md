# Sicherheitsnachweise für kostenfreie Kontrollen

Stand 2026-12-15. Die Nummern entsprechen den Kategorien und Positionen der [Sicherheitsliste](security-checklist-182.md). Ein Haken bezeichnet die jeweils genannte Kontrolle im dokumentierten Umfang. Offene Betriebsnachweise bleiben sichtbar. Die Liste ist keine Zertifizierung und kein vollständiger Produktionsfreigabenachweis.

Die ursprüngliche Zählung von 37 Haken vermischte Testnachweise mit Anbieterzusagen und dokumentierten Plänen. Nach erneuter Einordnung waren zunächst 12 Kontrollen im jeweiligen dokumentierten Umfang belegt. Die übrigen 25 wurden auf teilweise geprüft zurückgesetzt. Der aktuelle Stand und die Grenzen der späteren Nachweise stehen in der [Sicherheitsliste](security-checklist-182.md). Lokale und frühere Tests bestätigen keine vollständige Live-Abnahme aller Pfade.

## 3 und 4 Anwendung und API

| Kontrolle | Nachweis und Grenze |
|---|---|
| 3.8, 3.9, 3.11, 3.17 | HSTS, Security-Header und Clickjacking-Schutz sind in `next.config.ts` global konfiguriert. Eine öffentliche HEAD-Anfrage am 2026-12-15 auf die Wartungsseite lieferte HTTP 503 mit HSTS, CSP, X-Frame-Options, nosniff, Referrer-Policy und Permissions-Policy. Der lokal gebaute Next.js-Server lieferte für `/login` alle Header und wechselnde CSP-Nonces mit `frame-ancestors 'none'` ohne `unsafe-eval`. |
| 3.3, 3.12, 3.16 | Lokale Regressionstests für CSRF, Fehlerantworten und sichere Weiterleitungen bestanden. Die vollständige Prüfung aller Pfade mit aktiver Production-Sitzung steht aus. |
| 4.1 bis 4.5 | API-Authentifizierung, Rollen und Mandanten wurden in lokalen Matrizen geprüft. Verträge für Eingabegrößen, Validierung und Rate-Limits bestanden für ausgewählte Routen. Vollständige Abdeckung aller Endpunkte bleibt offen. |
| 4.12 | Der Stripe-Webhook prüft den unveränderten Request-Body mit dem Stripe-SDK. Ein lokaler Test akzeptiert eine gültige Signatur und weist veränderten Body, falschen Schlüssel und eine abgelaufene Signatur zurück. Es wurden keine Stripe-Anfragen versendet. |
| 4.13 | Die lokale Signaturprüfung weist eine alte Signatur zurück. Idempotenz und Wiederholungen innerhalb des Zeitfensters benötigen eine gesonderte vollständige Abnahme. |

## 5 Infrastruktur und Hosting

5.9 ist für die verifizierte Webdomain teilweise belegt. Vercel bestätigt die Domain-Zuordnung und übernimmt die Ausstellung und Erneuerung der Zertifikate. Die öffentliche HTTPS-Antwort wurde erfolgreich gelesen. Eine tatsächliche Erneuerung wurde noch nicht beobachtet. [Vercel zu SSL-Zertifikaten](https://vercel.com/docs/domains/working-with-ssl) und [Vercel zur Erneuerung](https://vercel.com/docs/domains/working-with-domains).

5.1 ist teilweise belegt. Lokale Entwicklung und ein Vercel-Projekt mit separaten Vorschauen sind vorhanden. Eine eigenständige Staging-Umgebung ist nicht abgenommen. Bei 5.15 schließt `.gitignore` lokale Umgebungsdateien aus und die Git-Dateiliste enthält keine solchen Dateien oder Dockerfiles. Die vollständige Prüfung aller Artefakte und Secret-Werte bleibt offen.

## 6 Software-Lieferkette

| Kontrolle | Nachweis und Grenze |
|---|---|
| 6.6 | CodeQL ist für JavaScript und TypeScript auf Pull Requests, `main` und wöchentlich konfiguriert. Der zuvor geprüfte Pull-Request-Lauf für Commit `a1c705ab` war erfolgreich. Ein erfolgreicher Lauf allein bestätigt keine vollständige Befundfreiheit. |
| 6.8, 6.9 | CI führt die Produktionsabhängigkeitsprüfung mit `npm audit --omit=dev --audit-level=high` aus. Der zuvor geprüfte CI-Lauf für `a1c705ab` war erfolgreich. Niedrigere Schweregrade lösen diesen Gate nicht aus. |
| 6.11, 6.12 | CI führt die Lizenzprüfung aus und erzeugt eine CycloneDX-SBOM als Artefakt. Der zuvor geprüfte CI-Lauf für `a1c705ab` war erfolgreich. |
| 6.4, 6.5, 6.15, 6.16 | Pull-Request-Schutz und Release-Matrix sind dokumentiert. Eine wiederholbare Freigabe mit unabhängiger Prüfung und eine vollständige Abnahme der Produktionsrechte bleiben offen. |
| 6.7, 6.13 | Ein zusätzlicher dynamischer Sicherheitstest und signierte Release-Artefakte sind für diesen Stand nicht nachgewiesen. |

6.18 ist teilweise belegt. Dependabot ist wöchentlich für npm und GitHub Actions konfiguriert. Der regelmäßige Bearbeitungsnachweis durch den Betreiber steht aus.

## 7 Monitoring und Erkennung

7.1 und 7.2 sind teilweise belegt. Die Anwendung schreibt Audit-Ereignisse in `audit_logs`; Clientrollen haben eingeschränkte Rechte. Ein unabhängiger, manipulationsgeschützter Logspeicher für alle Quellen ist nicht nachgewiesen. 7.3 und 7.4 sind teilweise belegt. Supabase führt Auth-Logs, deren Aufbewahrung und Alarmierung gesondert abzunehmen sind.

7.5 und 7.6 sind teilweise belegt. Rollenänderung, Mitgliedsentzug, Einladungen und weitere administrative Aktionen rufen `recordAuditEvent` auf. Ein fehlgeschlagener Schreibvorgang wird protokolliert und unterbricht die Aktion nicht. Die vollständige Ereignisabdeckung und zuverlässige Zustellung bleiben zu prüfen. Der Payload-Filter entfernt bekannte Schlüsselbezeichnungen und begrenzt Text. Eine Prüfung aller Logquellen auf enthaltene Geheimnisse steht für 7.13 aus.

7.9 bis 7.11 sind teilweise belegt. `/api/health`, Fehlererfassung und ein täglicher Alert-Cron sind vorhanden. Die Schwellenwertlogik wurde lokal getestet. Laufende externe Verfügbarkeitsüberwachung, Performance-Messung und bestätigte Alarmzustellung sind offen. Bei 7.14 gibt es eine zwölfmonatige Audit-Aufbewahrung mit begrenzter Bereinigung. Fristen der übrigen Anbieterlogs sind gesondert zu prüfen.

## 8 Wiederherstellung

Die [Wiederherstellungsplanung](disaster-recovery.md) enthält RPO- und RTO-Ziele sowie die Wiederanlaufreihenfolge. Damit sind 8.8 bis 8.10 dokumentiert. Das RPO von bis zu sieben Tagen setzt erfolgreiche wöchentliche Sicherungen voraus. Vier Stunden RTO sind ein Planwert ohne vollständige Produktionsmessung. Der lokale Restore-Nachweis und seine Grenzen stehen in [Datenbanksicherheit](security-database-controls.md). Automatisierung, regelmäßige Übungen und getrennte, geprüfte Sicherungen bleiben offen.

## 9 bis 11 Datenschutz, Governance und Vorfälle

9.10 ist teilweise belegt. Für Audit-Logs bestehen eine Frist und eine begrenzte Bereinigungsfunktion. Ein vollständiges Löschkonzept für alle Datenklassen und Auftragsverarbeiter fehlt. 9.14 ist teilweise belegt. Der Incident-Plan beschreibt die Erfassung und Bewertung möglicher Datenschutzverletzungen. Verantwortliche und Kontaktwege müssen vor dem Kundenbetrieb abschließend festgelegt werden. Eine rechtliche Gesamtprüfung ist offen.

10.2 bis 10.4 sind teilweise belegt. Das [Architektur-Inventar](security-architecture-inventory.md) und die Security-Policy enthalten Komponenten, Datenklassen und Risiken. Eine regelmäßige Aktualisierung und Risikoabnahme sind noch nachzuweisen.

10.5 ist durch die [Security-Policy](security-policy.md) dokumentiert. Der [Incident-Plan](incident-plan.md) dokumentiert für 11.1, 11.4 bis 11.6, 11.8 und 11.9 die Einstufung, Eindämmung, Beweissicherung, Rotation, Wiederherstellung und Nachbereitung. Die Dokumentation belegt keinen durchgeführten echten Vorfall. Vertretung, vollständige Dienstleisterkontakte und regelmäßige Übungen bleiben offen. Bei 11.7 gibt es einen Kommunikationsablauf, die endgültigen Zuständigkeiten und Kontaktwege fehlen noch.

## 12 Qualitätssicherung

| Kontrolle | Nachweis und Grenze |
|---|---|
| 12.2 | Automatisierte Sicherheitsverträge laufen in CI. Der zuvor geprüfte CI-Lauf für `a1c705ab` war erfolgreich. |
| 12.3 bis 12.5 | Lokale RLS-, Rollen-API- und Authentifizierungs-/MFA-Tests bestanden. Einzelheiten stehen im [Zugangszyklus](security-access-lifecycle.md) und im [Audit-Fortschritt](security-audit-progress.md). Die Tests decken die dort benannten Pfade ab. |
| 12.7 | Der transaktionale lokale Restore mit 33 Tabellen ist dokumentiert. Ein zusätzlicher isolierter Test des echten Restore-Skripts mit synthetischen Daten bestätigte Zeilen, Rechte, RLS und Auth-Trigger. |
| 12.11 | Nach Änderungen an TLS und Restore bestanden die zugehörigen lokalen Regressionstests. Der TLS-Test prüfte auch die Ablehnung einer unbekannten CA und eines falschen Hostnamens. Der Restore-Test wiederholte den Wiederherstellungspfad. |
| 12.1, 12.6, 12.12 | Release-Matrix und Dateivertragsprüfungen liegen vor. Eine vollständige aktuelle Freigabe einschließlich Upload-Laufzeittest und Abschlussbericht steht aus. |
| 12.8 bis 12.10 | Regelmäßige umfassende Prüfungen und unabhängige externe Abnahme sind offen. Eine kostenpflichtige Beauftragung wurde nicht vorgenommen. |

## Laufende Grenzen

Es wurden keine kostenpflichtigen Dienste aktiviert. Produktionsdaten wurden für die lokalen Tests nicht verwendet. Die Produktionsumgebung wurde in diesem Arbeitsschritt nicht verändert. Für die spätere Freigabe sind die offenen Punkte mit Verantwortlichen, tatsächlichen Betriebsanforderungen und gegebenenfalls einem Budgetentscheid zu behandeln.

## Lokale Verifikation am 2026-12-15

- TypeScript-Prüfung und Tenancy-Guard bestanden.
- Der vollständige Next.js-Produktionsbuild mit synthetischer lokaler Supabase-Konfiguration bestand. Die Schriften werden nach einem fehlgeschlagenen externen Abruf jetzt lokal eingebunden. Quellen und Lizenzen stehen in [Schriften](font-assets.md).
- Sieben Tests für Header, CSP, Stripe-Signaturen, Datenbank-TLS, Backup-Schutz, Datei- und Kalenderverträge bestanden. Weitere ausgewählte lokale Regressionstests bestanden ebenfalls.
- Der lokale Login-Smoke-Test bestätigte fünf Sicherheitsheader und unterschiedliche CSP-Nonces in zwei Antworten. Der Audit-Payload-Filter wird zusätzlich mit synthetischen Werten getestet.
- Die isolierten Postgres-Tests bestätigten Zertifikatsprüfung und Ablehnung fehlerhafter Zertifikate sowie den `public`-Restore einschließlich Zeilen, Rechten, RLS und Auth-Triggern. Ein vollständiger Restore einer gehosteten Supabase-Instanz ist damit noch nicht nachgewiesen.
- Der Build und die isolierten Docker-Proben wurden auf diesem Rechner ausgeführt. Die aktualisierten CI-Workflows müssen nach einem späteren Push erneut bestätigt werden.
