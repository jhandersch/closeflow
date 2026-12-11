# Nachweis: kritische Datenbankzugriffe und Audit-Log-Zugriffsrechte

Stand: 2026-12-11
Kontrolle: 02.15 – Protokollierung kritischer Datenbankzugriffe

## Production-Befund und Korrektur

Die read-only Production-Abfrage ergab vor der Korrektur auf `public.audit_logs` für `anon`, `authenticated` und `service_role` alle sieben Tabellenrechte (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`). RLS schützt Zeilen, ersetzt aber nicht die Tabellenrechte; insbesondere kann RLS ein Tabellen-`TRUNCATE` nicht zeilenweise beschränken.

Die bereits im Repository getestete Grant-Härtung wurde am 2026-12-09 über Supabase angewandt und mit Migration `20261209234806_restrict_audit_log_table_privileges` protokolliert. Sie widerruft alle bisherigen Rechte von `PUBLIC`, `anon`, `authenticated` und `service_role`, danach erhalten nur `authenticated` und `service_role` `SELECT`/`INSERT`.

Read-only Post-Migration-Prüfung mit `has_table_privilege` bestätigte:

| Rolle | SELECT | INSERT | UPDATE | DELETE | TRUNCATE |
|---|---:|---:|---:|---:|---:|
| `anon` | Nein | Nein | Nein | Nein | Nein |
| `authenticated` | Ja | Ja | Nein | Nein | Nein |
| `service_role` | Ja | Ja | Nein | Nein | Nein |

**Erneute Production-Prüfung 2026-12-11 (Katalog/Settings, ohne Logzeilen):** `anon` hat weiterhin keines der sieben Tabellenrechte. `authenticated` und `service_role` besitzen nur `SELECT`/`INSERT`; UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER sind false. `audit_logs` hat RLS aktiviert, `FORCE ROW LEVEL SECURITY` ist aus, und es existieren zwei Policies. Der `postgres`-Owner behält die erwarteten Owner-Vollrechte. `purge_expired_audit_logs(integer)` ist `SECURITY DEFINER`, ausführbar für `service_role` und `postgres`, nicht für `anon` oder `authenticated`. `pgaudit` ist nicht installiert; `pgaudit.log` ist `none`, und `log_statement` steht auf `ddl`. Damit ist kein Datenbank-Audit für direkte privilegierte SELECT-/DML-Aktionen nachgewiesen. Supabase dokumentiert PGAudit als Option zur selektiven Erfassung solcher PostgreSQL-Aktivitäten ([PGAudit: Postgres Auditing](https://supabase.com/docs/guides/database/extensions/pgaudit)); Aktivierung und Umfang sind hier nicht vorgenommen, weil Logvolumen, Retention und Weiterleitung noch nicht festgelegt sind.

Die bestehenden Audit-Log-RLS-Policies begrenzen weiterhin, welche Zeilen authentifizierte Nutzer lesen bzw. mit den dafür vorgesehenen Rechten anhängen dürfen. Die Retention-Bereinigung ist eine separate SECURITY DEFINER-Funktion mit service-role-only EXECUTE und benötigt kein direktes Tabellen-DELETE-Recht für `service_role`.

## Lokale Tests

- `node --test --test-isolation=none tests/supabase-function-grant-contract.test.mjs`: **11/11 bestanden** nach dem Timestamp-Abgleich.
- `node --test --test-isolation=none tests/audit-log-access-contract.test.mjs`: **1/1 bestanden**. Der npm-Wrapper scheiterte zuvor vor Teststart mit Windows `spawn EPERM`; derselbe Test lief mit explizitem `--test-isolation=none` erfolgreich.
- `npm run test:audit-log-retention`: **6/6 bestanden**.
- Die Integration-Suite `test:local-privileged-security-migrations` war zuvor lokal mit den Audit-Log-Rechteassertions bestanden (15/15 laut bestehendem Prüfprotokoll). Der aktuelle erneute Restore-/Docker-Test konnte wegen Docker-Desktop-HTTP-500 nicht ausgeführt werden.

## Umfangsgrenzen

02.15 bleibt **Teilweise**. Der Nachweis erfasst App-/API-Rollen und die konkrete Audit-Log-Tabelle. Er belegt nicht:

- wer Provider-Admin- oder direkte privilegierte SQL-Zugriffe ausführen darf und wie diese Zugriffe extern auditiert werden;
- manipulationsgeschützten oder unabhängigen Export, Loglückenalarmierung und Überwachung des fehlgeschlagenen Audit-Schreibens;
- vollständige Abdeckung aller sicherheitskritischen Anwendungsereignisse und ihre unabhängige fachliche Abnahme.

In der Live-Prüfung wurden keine Inhalte aus `audit_logs` gelesen und keine Auditzeilen verändert oder gelöscht.
