# Nachweis: Aufbewahrungs- und Löschfristen

Stand: 2026-12-11
Kontrolle: 02.16 – Definierte Aufbewahrungs- und Löschfristen

## Technische Bestandsaufnahme

| Bestand | Verifizierter technischer Stand | Verbleibender Nachweis / Entscheidung |
|---|---|---|
| `audit_logs` | Retention-SQL löscht Einträge älter als 12 Monate in begrenzten Batches. EXECUTE ist service-role-only; Vercel-Route ist täglich um 08:00 UTC konfiguriert. `node --test --test-isolation=none tests/audit-log-retention.test.mjs` bestand 6/6. Read-only Production-Aggregat am 2026-12-10: 1 Zeile insgesamt, 0 über 12 Monate. | Tatsächliche Cronausführung und Alarm bei ausbleibender Ausführung; Legal Hold/Ausnahme; Löschung aus Sicherungskopien und vorgeschriebene Belegaufbewahrung. |
| `security_events` | Read-only Production-Prüfung am 2026-12-10 ergab: `public.security_events` und Migration `20261130160000` existieren in Production nicht. Branch-Migrationen und App-Aufrufer sind vorhanden. | Retention, Ausschlüsse und Löschtest vor Rollout festlegen; einschließen, bevor Login-/Admin-Events geschrieben werden. |
| CRM-Trash / Soft-Delete | Im App-/Migrations-/Cron-Inventar wurden `deleted_at`- und Wiederherstellungspfade gefunden; keine zeitgesteuerte endgültige Purge-Funktion für diese Soft-Delete-Bestände gefunden. Konto-Löschung ist ein eigener, transaktionaler Pfad und kein Ersatz für altersbasierte Workspace-Datenretention. | Verantwortliche Rolle (Workspace-Kunde oder CloseFlow), Aufbewahrung im Papierkorb, endgültige Löschung inkl. abhängiger Tabellen und Nachweis auf Testdaten festlegen. |
| Auth-Konto und Profil | Selbstlöschung verlangt Authentisierung, AAL2 und Bestätigung. Sie ist von Provider-Auth-Logs, MFA-/Recovery-Daten, Audit- und Backupkopien zu unterscheiden. | Ende-zu-Ende-Löschbeleg über Auth, Identitäten, Sitzungen, Recovery-Daten, Workspace-Referenzen, Logs und Providerkopien. |
| `security_events`/`audit_logs`-Backups | Manuelle DB-Backups können vor der Ablauf-/Purge-Frist gelöschte Logs erneut enthalten. Free hat keine automatischen Provider-Backups; aktueller manueller Snapshot ist partiell. | Löschfristen/Rotation für beide Offlinekopien, Ausschlüsse oder dokumentierte Backup-Tombstone-Frist und Wiederherstellung nach Löschung definieren. |
| Supabase API-/DB-Logs | Aktuelle Dokumentation nennt im Free-Tarif regulär 1 Tag. Die Provider-Dokumentation beschreibt bei Überschreitung der Log-Query-Allowance einen degradierten Free-Zustand mit 1 Stunde Retention. | Tatsächlicher Allowance-/Degraded-Status, vollständige Service-Logklassen und eventuelle zusätzliche Anbieterfristen aus dem Dashboard/Vertrag prüfen. |
| Vercel Runtime-Logs | Aktuelle Vercel-Dokumentation: Hobby 1 Stunde. Das ist kurze Plattform-Fehlerdiagnostik, keine langfristige Auditkopie. | Log-Felder/PII, Funktions-/Middleware-Abdeckung sowie mögliche weitere projekt-/Vertragsfristen prüfen. Hobby hat laut bisherigen Projektprüfungen keinen Log Drain. |
| Supabase Storage-Objekte | Datenbankdump enthält Storage-Metadaten, nicht Objektbytes. Lösch- und Archivkopien müssen getrennt betrachtet werden. | Objektlebenszyklus, endgültige Löschung, Backup-/Archivfrist und Wiederherstellbarkeit einschließlich privater Inhalte testen. |
| OAuth-/Google-, Stripe-, Resend- und Azure-Verarbeitung | Projektcode enthält Widerrufs-/Löschpfade; Provider speichert zusätzlich die von CloseFlow übermittelten Daten und technische Ereignisse. | Je Anbieter Datentyp, Region, Betriebs-/Abuse-Log-Ausnahmen, Retention nach Vertrags-/Dashboardbeleg und Löschbestätigung festhalten. |

## Live-Nachprüfung 2026-12-11

- Read-only Production-Aggregat für `audit_logs`: 1 Zeile insgesamt, davon 0 älter als 12 Monate. Es wurden keine Felder/Logtexte gelesen.
- `public.security_events` existiert in Production weiterhin nicht; die notwendige Migration ist daher noch nicht produktiv ausgerollt.
- `vercel.json` plant `/api/cron/audit-log-retention` täglich um 08:00 UTC. `test:cron-auth-contract` besteht 1/1 (direkter Node-Aufruf mit `--test-isolation=none` nach `spawn EPERM` des npm-Wrappers); `test:audit-log-retention` besteht 6/6.
- Der read-only Runtime-Log-Abruf für den Cron-Endpunkt lief in ein Timeout. Es gibt damit keinen neuen Beleg über eine tatsächliche erfolgreiche Production-Ausführung oder über einen Alarm bei Ausbleiben.
- Keine Daten geändert oder gelöscht.

## Quellen für Providerfristen

- [Supabase Logs in Studio](https://supabase.com/docs/guides/observability/logs): API-/Datenbanklogs Free 1 Tag, Pro 7 Tage, Team 28 Tage, Enterprise 90 Tage.
- [Supabase Logs Query usage](https://supabase.com/docs/guides/platform/manage-your-usage/logs-query): bei Überschreitung der Query-Allowance beschreibt der Provider für Free eine degradierte Retention von 1 Stunde; diese Regel ist laut Dokumentation noch nicht durchgesetzt.
- [Vercel Runtime Logs](https://vercel.com/docs/logs/runtime): Hobby 1 Stunde, Pro 1 Tag, Enterprise 3 Tage (Observability-Plus-Ausnahmen separat).

## Bewertung

**Status: Teilweise.** Die technische 12-Monats-Regel für `audit_logs` ist implementiert und getestet. Das aktuelle Live-Aggregat zeigt keine überfällige Auditzeile. Das belegt weder, dass der tägliche Cron tatsächlich ausgeführt wird, noch deckt die Regel die übrigen Datenbestände und Kopien ab. Die App-Migration für `security_events` ist noch nicht Production; ihre Retention ist daher ein Rollout-Gate. CRM-Papierkorbfristen, Storage-/Backup-Lebenszyklen, Anbieter-/Subprocessor-Kopien und Ausnahmen/Legal Holds benötigen fachliche Freigabe und konkrete technische Nachweise.

## Abnahmepfad

1. Je Datenklasse Verantwortlichkeit, Zweck, Löschfrist, erforderliche Ausnahme/Legal Hold und Belegaufbewahrung freigeben lassen; fehlende Geschäfts-/Rechtsentscheidungen ausdrücklich als offen führen.
2. `security_events`-Retention vor dem Datenbankrollout mit der `audit_logs`-Regel abstimmen und Negativ-/Zeitgrenzentests ergänzen.
3. Cron-Ausführung und Alarm bei Fehler/Ausbleiben im Livebetrieb belegen.
4. Soft-Delete-/Trash-Purge in isolierten Tests mit abhängigen Kalender-/Aufgaben-/Kunden-/Workspace-Zeilen nachweisen.
5. Backup-Rotation, Storage-Objekte und Providerkopien mit sicheren Testdaten in einem vollständigen Lösch- und Restore-Szenario prüfen.
