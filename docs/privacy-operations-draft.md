# Datenschutzbetrieb – Arbeitsentwurf

Stand: 2026-12-05. **Nicht freigegeben und keine Rechtsberatung.** Dieser Entwurf ordnet bekannte technische Abläufe, listet fehlende Betriebsentscheidungen und gibt einen Arbeitsablauf für Betroffenenanfragen und Datenschutzverletzungen vor. Er ersetzt weder die Rechtsgrundlagenentscheidung noch ein freigegebenes Verzeichnis, AVV, Datenschutzinformation oder eine erforderliche DSFA. Solange die offenen Betreiber-, Anbieter- und Rechtsangaben fehlen, bleibt Go-live NO-GO.

## 1. Rollen und betroffene Gruppen

Die Rollen müssen je Verarbeitung und Vertrag festgelegt werden; Produktname oder Cloudkonto bestimmen sie nicht allein.

| Datenbereich | Arbeitshypothese zur Rolle | Vor Freigabe bestätigen |
|---|---|---|
| CloseFlow-Login, Kontosicherheit, Support, Abrechnung und eigene Betriebs-/Sicherheitslogs | CloseFlow kann hierfür selbst Verantwortlicher sein | Gesellschaft/Betreiber, konkrete Zwecke, Rechtsgrundlage, Empfänger, Speicherfristen und Kontakt fachlich und rechtlich bestätigen |
| CRM-Leads, Kundenkontakte, Aktivitäten, Aufgaben, Kalender und Dateien eines Kunden-Workspaces | Der Workspace-Kunde kann Verantwortlicher und CloseFlow Auftragsverarbeiter sein | Rollen je Produktfunktion, Kundenanweisung, Datenkategorien, Supportzugriff, Unterauftragsverarbeiter und AVV festlegen |
| Externe Anbieter (Supabase, Vercel, Azure/Microsoft, Google, Resend, Stripe) | Je Anbieter und Zweck Auftragsverarbeiter, eigener Verantwortlicher oder unabhängiger Anbieter; nicht pauschal einordnen | Vertragsrolle, tatsächliche Produktionskonfiguration, Subprocessor, Verarbeitungsort, Transfermechanismus und Frist pro Anbieter belegen |

**Kein Rollenurteil ist hier abschließend getroffen.** Besonders Anfragen von CRM-Kontakten eines Kunden-Workspaces müssen an den zuständigen Kunden-Verantwortlichen weitergeleitet und nach dessen dokumentierter Weisung behandelt werden. Anfragen zu CloseFlow-Konten/Betriebsdaten benötigen einen eigenen Verantwortlichen.

## 2. Verzeichnis der Verarbeitungstätigkeiten – Arbeitsregister

Art. 30 DSGVO nennt u. a. Verantwortliche/Kontakt, Zwecke, Kategorien betroffener Personen und Daten, Empfänger, Drittlandtransfers und Garantien, vorgesehene Löschfristen sowie – soweit möglich – eine allgemeine Beschreibung technischer und organisatorischer Maßnahmen. Das bestehende [Architektur-/Datenflussinventar](./security-architecture-inventory.md) beschreibt DF-01 bis DF-13 technisch, ist aber noch kein freigegebenes Verzeichnis. Die folgende Übersicht ist die offene Vervollständigungsliste:

| Datenfluss | Bekannter technischer Zweck / Datenklasse | Empfänger laut Architekturinventar | Im formalen Verzeichnis noch einzutragen |
|---|---|---|---|
| DF-01 Browser ↔ Vercel/Next.js | Anmeldung, App-Betrieb, CRM-Ansichten, Nutzereingaben und Dateien | Vercel | Kategorien Personen/Daten, Rolle, Rechtsgrundlage, Frist/Logs, Region/Transfer, TOMs |
| DF-02 Browser ↔ Supabase Auth/PostgREST/Storage | Anmeldung und direkter Zugriff auf Workspace-/CRM-Daten und Dateien | Supabase | Rollen, Zweck je Produktfunktion, Empfänger/Region, Frist für Daten und Storageobjekte, TOMs |
| DF-03 Vercel ↔ Supabase DB/Auth/Storage | Geschäftslogik, Jobs, Auth-Administration und Systemoperationen | Supabase | Verantwortlichkeit je Operation, Datenkategorien, Aufbewahrung, Empfänger/Region, TOMs |
| DF-04 Vercel → Azure OpenAI | KI-Anfragen mit funktionsabhängigem Lead-/Kunden-/Aktivitätskontext | Microsoft/Azure | Zweck/Umfang je KI-Funktion, Datenminimierung, Rolle/Rechtsgrundlage, Global-Deployment-Transfer, Abuse-Monitoring/Frist, AVV |
| DF-05 Browser/Vercel ↔ Google OAuth/Gmail/Kalender | OAuth, Versand und Kalenderzugriff inkl. Tokens/Termindaten | Google | Endgültige Scopes, Zwecke, Betroffenengruppen, Rolle, Transfer/Vertrag, Token-/Providerfristen |
| DF-06 Vercel → Resend → Empfänger | Einladungen, Benachrichtigungen und Alarm-E-Mails | Resend und Mailanbieter der Empfänger | Zweck/Rechtsgrundlage, Empfängerkategorien, Region/Transfers, Fehler-/Nachrichtenlogs und Fristen |
| DF-07 Browser/Vercel ↔ Stripe | Checkout, Abrechnung und Subscription-Webhooks | Stripe | Rollen, Datenkategorien, Abrechnungsaufbewahrung, Transfers, Verträge und produktiver Modus |
| DF-08 GitHub → Actions/npm → CI-Artefakte | Quellcode, Build, Sicherheitsprüfungen, Metadaten/SBOM | GitHub, Actions- und npm-Anbieter | Personenbezug/Benutzer- und Buildmetadaten, Aufbewahrung, Zugriffsrollen, Anbieter/Region/Vertrag |
| DF-09 Vercel Deployment und Cron | Deployment-, Laufzeit- und geplante Betriebs-/Sicherheitsfunktionen | Vercel, angebundene Datenprovider | Datenkategorien je Job, Logs/Retention, Zweck, Region/Transfer und Berechtigte |
| DF-10 frühere Avatar-URL | Historischer externer Bildabruf; im Repository blockiert | Externe URL-Ziele (historisch) | Gespeicherte Altwerte, möglicher früherer Zugriff, Lösch-/Nachweisentscheidung und Produktions-Rollout prüfen |
| DF-11 Supabase Auth → E-Mail | Authentifizierungs-/Bestätigungsnachrichten | Supabase und E-Mail-Zustellprovider | Konkreter aktiver Zustellweg, Inhalt, Empfänger, Rolle, Region/Transfer, Logs/Frist |
| DF-12 Supabase Auth ↔ Google/Microsoft Social Login | Identitätsanmeldung, E-Mail und Auth-Claims | Google und Microsoft | Produktive Provider/Claims, Empfänger, Zweck/Rechtsgrundlage, Transfer, Konfiguration/Retention |
| DF-13 CloseFlow-Projektbereich ↔ Vercel KI-Modellanbieter | Projektbezogene Code-/Chatdaten gemäß Projektoption | Vercel und KI-Modellanbieter | Einstellung erneut prüfen; Datenumfang/Empfänger/Region/Frist, Zweck und rechtliche Grundlage; nicht mit CRM-Produktfluss vermischen |

**Freigabe-Gates pro Zeile:** benannter Betreiber und Rolle; Zweck; Rechtsgrundlage und ggf. Einwilligungsnachweis; Kategorien Betroffener/Daten; Empfänger/Unterauftragsverarbeiter; Drittlandtransfer und Garantien; konkrete Frist oder prüfbare Kriterien; technische/organisatorische Maßnahmen; Datum, Prüfer und nächster Review. Fehlende Werte bleiben explizit `TBD`, nicht durch angenommene Standardtexte ersetzt.

## 3. Löschung, Aufbewahrung und Datenexport

| Datenbestand | Derzeit bekannter technischer Stand | Offene Freigabe/Nachweis |
|---|---|---|
| `audit_logs` | Retention-Purge nach 12 Monaten, service-role-only; Route täglich um 08:00 UTC geplant. Test `audit-log-retention` 6/6. Live-Aggregat 2026-12-10: eine Zeile, keine älter als 12 Monate. | Tatsächliche tägliche Cronausführung/Alarmierung, Ausnahmen/Legal Hold, Mitlöschung in Backups und Nachweisaufbewahrung |
| `security_events` | Migrationen und App-Aufrufer liegen im Branch, aber Read-only Production-Prüfung 2026-12-10 bestätigt: Tabelle und Migration `20261130160000` fehlen dort. | Retention und Löschpfad vor Produktions-Rollout festlegen, testen sowie Provider-/Exportkopien erfassen |
| Workspace-CRM-/Kontaktinhalte | Nutzergesteuert; Konto-Lösch-RPC entfernt Einzelarbeitsbereichsdaten, übergibt bestimmte gemeinsame Workspace-Zeilen an Owner oder verweigert Löschung bei Workspace mit Mitgliedern. Soft-Delete/Trash ist für CRM-Objekte implementiert; eine zeitgesteuerte endgültige Bereinigung dieser Trash-Bestände wurde im Cron-/Migrationsinventar nicht gefunden. | Vollständige Tabellen-/Foreign-Key-/Storage-Matrix; Rolle des Kunden als Verantwortlicher und Verfahren für Kontaktanfragen; konkrete Speicher-/Backupfristen und Frist für endgültige Bereinigung |
| Auth-Konto/Profil | Konto-Löschroute verlangt Authentisierung, AAL2 und Bestätigung; Google-Widerruf schlägt bei Fehlern fail-closed fehl | End-to-End-Abdeckung weiterer Provider, Benachrichtigung, Auth-/Logkopien und erfolgreicher Löschbeleg |
| Supabase Storage | DB-Backups enthalten Dateiobjekte nicht; das Backupskript bricht bei vorhandenen Objekten ab | Objektauslöschung, Tombstone-/Backupfristen und vollständige Medienwiederherstellung klären |
| Google-Tokens/Kalender, Stripe- und Resend-Kopien | Einzelne Widerrufs-/Integrationspfade sind dokumentiert | Anbieterretention, Empfänger-/Providerkopien und deren Löschbestätigung je Vertrag klären |
| Azure-KI-Anfragen | Prompts/Antworten werden laut Review nicht absichtlich als Produktkonversation gespeichert | Global-Deployment, Abuse-Monitoring, mögliche Providerretention und anwendbare Ausnahmen/Fristen bestätigen |
| Vercel-/Supabase-Providerlogs | Vercel Hobby Runtime-Logs: 1 Stunde; Supabase Free API-/DB-Logs: regulär 1 Tag. Supabase dokumentiert bei überschrittener Log-Query-Allowance eine degradierte Free-Retention von 1 Stunde. | Laufzeit-/Auth-/Edge-/Fehlerlogs vollständig abgleichen; Vertragsfristen, Exporte und Löschpfade bestätigen; degraded-state/Allowance überwachen |
| Manuelle Backups | Letzter dokumentierter Einzelstand vom 2026-12-08 ist partiell; Free-Tarif ohne automatische DB-Backups. Separate F:-Kopie stammt vom 2026-10-25. | feste Rotation/End-of-life, externe Kopien, Recovery Keys, Löschmethode und Bestätigung je Medium dokumentieren |

`GET /api/leads/export` exportiert aktive Leads als CSV/XLSX; `GET /api/customers/export` liefert eine Kunden-/Leads-Zusammenfassung als CSV/XLSX. Diese Workspace-Funktionen sind **kein vollständiger Auskunfts-/Portabilitätsexport**: Auth-/Profil-, Integrations-, Audit-, Provider-, Datei-, Aktivitäten-/Aufgaben- und weitere personenbezogene Bestände sind darin nicht vollständig abgedeckt. Format, Umfang, Drittbetroffenendaten, Zugriff und Antwortverantwortung müssen je Antrag geprüft werden.

## 4. Verfahren für Betroffenenanfragen (Arbeitsablauf)

Der Ablauf gilt als Organisationsentwurf und muss nach Festlegung der Rollen, Kontaktwege und Zuständigen freigegeben und geübt werden.

1. **Eingang registrieren:** Jede Anfrage unabhängig vom Kanal annehmen/weiterleiten. Eingangsdatum/-zeit, Kontaktweg, angefragtes Recht, betroffene Person/Konto/Workspace und zuständige Rolle im vertraulichen Tracker erfassen; Inhalte und Ausweisdokumente nicht unnötig kopieren.
2. **Rolle bestimmen:** CloseFlow-Kontodaten von CRM-Daten im Kunden-Workspace trennen. Bei Auftragsverarbeitung die Anfrage unverzüglich an den Kunden-Verantwortlichen übergeben und nach dokumentierter Weisung unterstützen.
3. **Identität angemessen prüfen:** Nur zusätzliche Angaben anfordern, wenn begründete Zweifel bestehen; möglichst bestehende authentifizierte Sitzung/Account nutzen und keine übermäßigen Identitätsbelege sammeln.
4. **Frist starten:** Antwort ohne unangemessene Verzögerung, grundsätzlich innerhalb eines Monats nach Eingang. Bei Komplexität oder hoher Zahl kann die Frist um höchstens zwei weitere Monate verlängert werden; Gründe und Verlängerung der anfragenden Person innerhalb des ersten Monats mitteilen.
5. **Scope und Ausnahmen prüfen:** Daten über App, Datenbank, Auth, Integrationen, Dateien, Audit-/Providerlogs und relevante Auftragsverarbeiter suchen. Rechte betroffener Dritter und gesetzliche Aufbewahrung/sonstige Ausnahmen im Einzelfall durch zuständige Fach-/Rechtsverantwortliche bewerten.
6. **Sicher bereitstellen:** Antwort und Datenkopie über einen zugriffsbeschränkten Kanal bereitstellen; Exportumfang, Korrektur/Löschung/Einschränkung/Widerspruch/Portabilität sowie nicht erfüllbare Teile und Gründe dokumentieren.
7. **Abschluss protokollieren:** Zeitpunkte, Identitätsprüfung (nur Ergebnis), Suchbereiche, beteiligte Auftragsverarbeiter, Entscheidung, Verlängerung, Antwortkanal, Lösch-/Exportbestätigung und offene Folgemaßnahmen protokollieren. Kein Ticket-/Auditlog mit vollständigen CRM-Daten, Ausweisdokumenten oder Antwortpaketen.

| Vorgangs-ID | Eingang / Friststart | Recht / Bereich | Controller/Processor | Identität geklärt | Systeme/Provider durchsucht | Fristverlängerung / Grund | Ergebnis / sicherer Kanal | Abschluss / Prüfer |
|---|---|---|---|---|---|---|---|---|
| Noch kein Verfahrenstracker freigegeben | — | — | — | — | — | — | — | Zuständige Person nach Firmengründung festlegen |

## 5. Datenschutzverletzungen und 72-Stunden-Frist

1. **Zeitpunkt feststellen:** erster Kenntniszeitpunkt, Meldung, erkannte Systeme/Daten und laufende Eindämmung dokumentieren; Belege sichern und Systemzustand nicht unnötig überschreiben.
2. **Rolle und Umfang bestimmen:** ob CloseFlow Verantwortlicher oder Auftragsverarbeiter ist, betroffene Workspace-/Kontodaten, Kategorien/ungefähre Zahl, Empfänger, Zeitraum, Verfügbarkeit/Vertraulichkeit/Integrität und mögliche Folgen ermitteln.
3. **Als Auftragsverarbeiter:** zuständigen Kunden-Verantwortlichen ohne unangemessene Verzögerung informieren und die für seine Bewertung erforderlichen Fakten/Updates bereitstellen.
4. **Als Verantwortlicher:** dokumentierte Einzelfall-Risikobewertung durchführen. Eine Meldung an die Aufsichtsbehörde ist erforderlich, sofern die Verletzung voraussichtlich zu einem Risiko für Rechte/Freiheiten führt; sie erfolgt ohne unangemessene Verzögerung und, soweit machbar, binnen 72 Stunden nach Kenntnis. Wird die Frist überschritten, Verzögerung begründen. Auch nicht gemeldete Verletzungen samt Gründen dokumentieren.
5. **Benachrichtigung Betroffener:** bei voraussichtlich hohem Risiko ohne unangemessene Verzögerung informieren; mögliche Ausnahmen nur nach fachlicher Prüfung dokumentieren.
6. **Entscheidung/Kommunikation:** benannte Datenschutz-/Incident-Verantwortung, Vertretung, zuständige Behörde/Kundenkontakt, freigegebene Nachricht, Zeitpunkte und Nachweise ergänzen. Kontakte und Rechts-/Kommunikationsfreigabe sind derzeit nicht eingetragen.

## 6. DSFA-Screening

Vor einer neuen oder wesentlich geänderten Verarbeitung wird ein Screening mit Art, Umfang, Kontext und Zweck vorgenommen. Festzuhalten sind: Verarbeitung, betroffene Personengruppen/Daten, Technologien, Datenmengen/Frequenz, systematische Bewertung/Profiling, sensible/hochpersönliche Inhalte, vulnerable Personen, Zusammenführung, Überwachung, Empfänger/Transfers, mögliche Schäden, bestehende Maßnahmen, Restrisiko, Entscheidung ob DSFA erforderlich, Prüfer und Datum. Besonders Azure Global Standard mit CRM-Kontext, umfangreiche CRM-Freitexte und neue KI-/Integrationsfunktionen sind im Screening zu behandeln; das Screening selbst entscheidet nicht vorweg, ob eine DSFA erforderlich ist. Bei hohem Restrisiko ist die weitere gesetzlich erforderliche Prüfung vor Verarbeitung zu eskalieren.

## 7. Offene Freigaben vor Go-live

- Gesellschaft/Verantwortliche, Datenschutzkontakt, Vertretung und ggf. DSB-Anwendbarkeit festlegen.
- Rollen und Rechtsgrundlagen je Verarbeitung sowie Verarbeitungsverzeichnis fachlich/rechtlich freigeben.
- Echte Datenschutzhinweise, Anbieter-/Subprocessor-/Transferlisten und AVVs abschließen; produktive Vercel/Supabase/Azure/Google/Resend/Stripe-Einstellungen belegen.
- Fristen und Löschung für jede Datenklasse, Backup, Storageobjekt, Providerlog, OAuth-Token, KI-Anfrage und rechtliche Ausnahme festlegen und technisch prüfen.
- Betroffenenanfrage-/Export-/Löschprozess und Datenschutzverletzungs-Tracker mit Kontakten und Vertretung bereitstellen und üben.
- DSFA-Screening durchführen; bei Erforderlichkeit die DSFA vor Verarbeitung freigeben.

## Quellen

- [DSGVO, Verordnung (EU) 2016/679 – insbesondere Art. 12–14, 17, 20, 28, 30, 33–35](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32016R0679)
- [EDPB: Leitlinien 01/2022 zum Auskunftsrecht](https://www.edpb.europa.eu/documents/guideline/guidelines-012022-on-data-subject-rights-right-of-access_en)
- [EDPB: Frist und Verlängerung bei Auskunftsanfragen – Kurzfassung](https://www.edpb.europa.eu/system/files/documents/2025-09/right-of-access-guidelines-summary_en.pdf)
- [BfDI: Datenschutzverletzungen / Meldepflichten (Informationsbroschüre)](https://www.bfdi.bund.de/SharedDocs/Publikationen/Infobroschueren/INFO6.pdf?__blob=publicationFile&v=34)
