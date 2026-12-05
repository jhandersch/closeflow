# Sicherheits-Governance – Betriebsentwurf

Stand: 2026-12-05. **Arbeitsvorlage, noch nicht vom künftigen Unternehmen freigegeben.** Ein ausgefülltes Raster ist erst dann ein Betriebsnachweis, wenn Owner, Datum, Ergebnis und Folgeaufgaben eingetragen sind. Bis zur Benennung eines Verantwortlichen und einer Vertretung bleibt der Betrieb ein Einzelpersonenrisiko.

## 1. Rollen und Freigabe

Nach der Firmengründung sind mindestens Informationssicherheits-Owner, Stellvertretung, Datenschutzkontakt (soweit zutreffend), technische Betriebsverantwortung und Freigabeberechtigte namentlich mit Vertretung zu dokumentieren. Eine Person kann mehrere Rollen tragen, aber eine unabhängige Freigabe muss als nicht verfügbar markiert und als Restrisiko behandelt werden.

| Rolle | Name/Kontakt | Vertretung | Freigabebereich | Status |
|---|---|---|---|---|
| Informationssicherheits-Owner | Nach Firmengründung | Offen | Risiko-/Policy-Review und Maßnahmen | Nicht benannt |
| Datenschutzkontakt / Verantwortlicher | Nach Firmengründung und Rollenprüfung | Offen | Datenschutzanfragen und Vorfallbewertung | Nicht benannt |
| Technische Betriebsverantwortung | Nach Firmengründung | Offen | Provider, Deployments, Backup und Zugriff | Nicht benannt |
| Unabhängiger Reviewer | Externe oder getrennte Person | Offen | Hochrisiko-Ausnahmen, Pentest-Nachtest | Nicht benannt |

## 2. Kontrollkalender

| Frequenz / Auslöser | Mindestumfang | Nachweis |
|---|---|---|
| Monatlich | Sicherheitsmeldungen und offene kritische/hohe Abhängigkeiten, ablaufende Ausnahmen, externe Incident-/Uptime-Alarme prüfen | Datum, Prüfer, Abweichungen, Tickets/Owner/Frist |
| Vierteljährlich | App-/Provider-/GitHub-Zugriffe und offene Einladungen prüfen; Risikoregister, Provider/Subprocessor-Änderungen und Reaktionspläne abgleichen | Export/Quelle, Soll/Ist, Entfernte/Berechtigte, Entscheidungen und Folgeaufgaben |
| Jährlich sowie bei wesentlicher Änderung | Policies, Klassifizierung, Inventar, Datenschutz-/Lieferantenanforderungen, Incident-/Recovery-Runbooks überprüfen; Awareness auffrischen | Version, Genehmiger, Änderungsgrund und Bekanntgabe |
| Vor neuem Anbieter, neuer Datenklasse, KI-/OAuth-Funktion oder Standortwechsel | Datenfluss, Rollen, Region/Transfer, Zugriff, Retention, Bedrohungen und DSFA-Screening prüfen | dokumentierte Vorabentscheidung; nötige Verträge/Tests vor Aktivierung |
| Nach Vorfall, Übung oder kritischem Finding | Wirksamkeit, Scope, Root Cause und Wiederholungsrisiko beurteilen; Maßnahme und Retest terminieren | Incident-/Finding-ID, Owner, Fälligkeit, Retestbeleg und Abschlussfreigabe |

## 3. Inventar und Klassifizierung

`security-architecture-inventory.md` und `risk-register.md` sind technische Ausgangsregister. Für jeden produktiven oder sicherheitsrelevanten Eintrag mindestens ergänzen: eindeutige ID, System/Datenbestand, Geschäfts-/Sicherheitszweck, Datenklasse, verantwortlicher Owner, Betreiberkonto und Identitäten, Datenregion/Vertrag, Abhängigkeiten, Kritikalität, Backup-/Retention-/Löschpfad, Wiederherstellungsverfahren, Status, letzte Prüfung und nächste Fälligkeit. Keine Secret-Werte in das Inventar kopieren.

Klassifizierung nach `security-policy.md` auf alle Tabellen/Storageobjekte, Exporte, Supportdaten, Telemetrie, Entwicklungs-/Testdaten und Backups anwenden. Für vertrauliche und streng vertrauliche Daten jeweils erlaubte Speicherorte, Übertragung, Rollen, Export, Supportzugriff, Aufbewahrung und Vernichtung festlegen. Synthetische Testdaten bevorzugen; Produktionskopien benötigen vorherige Freigabe und dokumentierte Schutz-/Löschmaßnahmen.

| Asset-ID | System/Datenklasse | Owner | Kritikalität | Region/Provider | Backup/Retention | Letzter Review | Nächster Review | Ergebnis/Maßnahme |
|---|---|---|---|---|---|---|---|---|
| Noch nicht vervollständigt | Siehe Architektur- und Datenflussinventar | Offen | Offen | Teilweise inventarisiert | Im Lösch-/DR-Entwurf | — | — | Firmeninventar abgleichen |

## 4. Risiko- und Ausnahmeprozess

Jedes Risiko/Finding erhält ID, betroffene Assets/Datenklassen, Bedrohung/Ursache, Eintrittswahrscheinlichkeit, Auswirkung, vorhandene Kontrollen, Restrisiko, Behandlungsentscheidung (beheben, vermeiden, übertragen oder befristet akzeptieren), Owner, Termin, Freigabe und Retest. Hohes/kritisches Restrisiko und jede Release-Gate-Ausnahme brauchen eine zweite, unabhängige Freigabe; falls eine solche Person noch fehlt, ist die Ausnahme nicht freigegeben und das Gate bleibt NO-GO.

| Ausnahme-ID | Kontrolle/Risiko | Begründung und Scope | Kompensierende Maßnahme | Owner | Genehmiger | Start/Ablauf | Prüftermin / Status |
|---|---|---|---|---|---|---|---|
| Keine freigegebene Ausnahme dokumentiert | — | — | — | — | — | — | Jede beantragte Ausnahme separat erfassen; keine pauschale oder unbegrenzte Genehmigung |

Keine Ausnahme darf Gesetz, Datenschutzpflichten, Pflichtprüfungen, Secret-Schutz oder einen ausdrücklich gesetzten P0-/NO-GO-Gate stillschweigend übergehen. Abgelaufene Ausnahme automatisch als offen behandeln und vor Ablauf neu bewerten.

## 5. Personal, Dienstleister und Zugriff

- Vor erstem Konto- oder Datenzugriff: Identität, minimal nötige Rolle, MFA, genehmigtes Gerät/Passwortmanager, Vertraulichkeitsverpflichtung, Datenschutz-/Sicherheitsunterweisung und verantwortlichen Sponsor dokumentieren.
- Bei Rollenwechsel: alte Rechte zeitnah entfernen, neue Rechte separat genehmigen und privilegierte Änderungen auditieren.
- Beim Austritt oder Sicherheitsverdacht: Zugänge und Sitzungen sperren/widerrufen, offene Tokens/Secrets nach Risiko rotieren, Geräte/Datenträger zurücknehmen, Datenkopien sichern oder löschen und Abschluss durch zweite Person prüfen, soweit verfügbar.
- Für Anbieter: Zweck und Datenklassen, Rolle/AVV, Unterauftragnehmer, Regionen/Transfers, Zugriff/MFA, Verschlüsselung, Incident-Fristen, Retention/Löschung, Backups, Auditnachweise, Exit/Export und Änderungsmitteilung vor Einsatz festhalten. Wesentliche Vertrags-/Regionänderungen lösen eine Neubewertung aus.

| Person/Anbieter | Zugriff/Zweck | Freigabe/Vertrag | Training/Vertraulichkeit | Letzte Prüfung | Entzug/Löschbeleg |
|---|---|---|---|---|---|
| Nur aktueller Einzelbetreiber; Anbieterprüfung unvollständig | Siehe Architektur-/Datenschutzinventar | Firmenverträge offen | Organisationsnachweise fehlen | Noch keine vollständige Prüfung | Bei Wechsel nachweisen |

## 6. Interne Prüfung, Training und unabhängiger Test

Interne Prüfungen stichprobenartig anhand der 182 Kontroll-IDs durchführen. Pro Prüfung Scope, Kontroll-ID, Prüfer, Datum, Quelle/Commit/Konsolenbeleg, Soll, Ergebnis, Finding-Schwere, Owner, Termin und Retest notieren. Autor und Implementierer gelten nicht allein als unabhängige Abnahme des eigenen High-Risk-Fixes.

Vor Konto-/Datenzugriff und danach mindestens jährlich einweisen in Phishing/MFA, Geheimnisse, Datenklassifizierung, Kunden-/Betroffenenanfragen, sichere Exporte, Vorfallmeldung, sichere Testdaten, Geräte und Offboarding. Trainingsnachweis enthält Datum, Themen/Version, Teilnehmende, Ergebnis und nächste Wiederholung. Für zusätzliches Personal bleibt Training vor Zugriff verpflichtend.

Derzeit gibt es keine Teilnehmenden, absolvierte Schulung oder Abschlussnachweise in diesem Projekt; diese Vorlage ist kein Trainingsbeleg.

Vor Kundenrelease ist ein unabhängiger Penetrationstest mit abgestimmtem Scope (Web, Auth/MFA/Recovery, Mandantentrennung/RLS, APIs/Uploads/Exports, Integrationen/Webhooks und Cloud-Konfiguration) durch qualifizierte externe Prüfer abzuschließen. Kritische/hohe Findings müssen behoben, unabhängig nachgetestet und schriftlich freigegeben sein. Der interne Contract-Test oder CI ersetzt diesen Test nicht.

## 7. Offene Betriebsnachweise

- Namentlicher Owner, Stellvertretung, unabhängige Freigabe und tatsächliche Firmenzuständigkeit eintragen.
- Unternehmens-Assetinventar einschließlich Endgeräten, Personen, Konten, Verträgen und Datenklassen vervollständigen.
- Erstes datiertes Risiko-/Zugriffs-/Providerreview durchführen und Maßnahmen mit Owner/Termin festhalten.
- Policies fachlich freigeben, versionieren, Mitarbeitenden bekanntgeben und jährlich überprüfen.
- Mitarbeitenden-/Auftragnehmer-Unterweisung und Vertraulichkeitsvereinbarungen vor Zugriff nachweisen.
- Externen Pentest beauftragen, Befunde beheben und Retests dokumentieren.
- Ausgefüllte Review-/Ausnahme-/Training-/Offboarding-Nachweise geschützt ablegen und Zugriff/Retention festlegen.

Release-Entscheidung und verbindliche NO-GO-Kriterien bleiben in [`security-release-plan.md`](./security-release-plan.md). Dieses Dokument hebt keine offene Kontrolle automatisch auf.
