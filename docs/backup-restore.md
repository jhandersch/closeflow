# Backup und Restore (Supabase, manuell)

Stand: 2026-12-10. Das Projekt läuft auf dem Supabase Free Plan ohne Provider-Backups. Dieses Verfahren ist daher die einzige Sicherung.

## Backup erstellen

Voraussetzungen: Docker Desktop läuft, Ziel ist ein lokales, vollständig mit BitLocker verschlüsseltes NTFS- oder ReFS-Laufwerk mit aktivem Schutz (BitLocker To Go), Host und Benutzer stammen aus der Supabase-Verbindung „Session pooler“. Das Skript prüft Dateisystem, Volume-Verschlüsselung und Schutzstatus vor jeder Schreibaktion. exFAT und FAT32 werden abgelehnt, weil sie die benötigte Windows-ACL nicht unterstützen. Der neue Backupordner erhält anschließend eine unabhängige ACL nur für den aktuellen Nutzer, SYSTEM und lokale Administratoren; jeder ACL-Fehler bricht den Lauf ab.

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup-supabase.ps1 -DbHost "<HOST>" -DbUser "<BENUTZER>"
```

Das Passwort wird verdeckt abgefragt. Das Skript schreibt `backup-<Zeitstempel>` mit `public.sql`, `public-privileges.sql` (Schema mit Rechten, für den Restore), `auth-data.sql`, `storage-metadata.sql`, `migrations-ledger.sql` und `SHA256SUMS.txt`.

`auth-data.sql` enthält Passwort-Hashes und MFA-Daten. Nie ins Repository legen und nur auf verschlüsselten Medien speichern.

Nach jedem Lauf (und nach jedem Kopieren auf ein weiteres Medium) Prüfsummen und Vollständigkeit kontrollieren:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-supabase-backup.ps1 -BackupDir "F:\CloseFlow-Backups\backup-<Zeitstempel>"
```

## Regelmäßiger Ablauf

Der vereinbarte Rhythmus ist wöchentlich sowie zusätzlich vor Datenbankmigrationen oder geplanten Restore-Arbeiten:

1. Docker Desktop starten und das verschlüsselte USB-Laufwerk anschließen/entsperren.
2. Das Backup-Skript mit dem aktuellen Session-Pooler-Host und -Benutzer ausführen.
3. Prüfen, dass der Lauf erfolgreich war; anschließend das Prüfsummen-Skript auf dem neuen Backup-Ordner ausführen.
4. Eine zweite Kopie auf ein separates, verschlüsseltes Medium an einem anderen Ort kopieren. Dort Prüfsummen prüfen und die ACL setzen:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\protect-backup-directory.ps1 -BackupDir "G:\CloseFlow-Backups\backup-<Zeitstempel>"
powershell -ExecutionPolicy Bypass -File .\scripts\verify-supabase-backup.ps1 -BackupDir "G:\CloseFlow-Backups\backup-<Zeitstempel>"
```
5. Die zweite Kopie liegt auf einem zweiten verschlüsselten Stick (BitLocker To Go); laut Nutzer werden die Sticks getrennt gelagert und die Wiederherstellungsschlüssel separat aufbewahrt. Für die Auth-Daten keine unverschlüsselte Cloud-Kopie verwenden.
6. Wöchentliches Backup am Samstag gegen 22:00 Uhr. Dieser Termin ist mit dem Nutzer abgestimmt, aber noch nicht in einem Kalender eingetragen.

## Nicht enthalten / harte Grenzen

- Dateiinhalte aus Supabase Storage (nur Metadaten). Der Bucket `closeflow-files` war am 2026-10-19 leer.
- Vault-/Verschlüsselungs-Rootschlüssel, Custom-Role-Passwörter, Edge-Function-Secrets, Vercel- und Stripe-Konfiguration.
- Das Backup-Skript bricht ab, wenn Storage-Dateien vorhanden sind, damit kein unvollständiges Backup als erfolgreich erscheint. In dem Fall müssen die Dateiinhalte separat gesichert werden, bevor ein vollständiges Backup möglich ist.

## Restore (getestet gegen lokalen Supabase-Stack)

1. Neues Supabase-Projekt oder lokalen Stack bereitstellen. Auth-Schema muss mindestens so neu sein wie das der Quelle (siehe Befund unten).
2. `drop schema public cascade;` (der Dump legt `public` selbst an).
3. `auth-data.sql` mit `SET session_replication_role = replica;` voranstellen und per `psql` einspielen.
4. `public.sql` ebenso, mit `--single-transaction -v ON_ERROR_STOP=1`.
5. Migrations-Ledger bei Bedarf aus `migrations-ledger.sql` einspielen.
6. Zeilenzahlen je Tabelle mit den `COPY`-Blöcken der Datei vergleichen.

## Testergebnis 2026-10-19

- `public.sql`: 37 Tabellen, 5.061 Zeilen, 84 Policies, RLS auf allen 37 Tabellen; Restore ohne Fehler, keine Zeilenabweichung.
- `auth-data.sql`: 3 Nutzer, Identitäten und MFA-Faktor wiederhergestellt; keine verwaisten Verweise von `workspace_members` und `workspaces` auf `auth.users`.
- Befund: Das lokale Auth-Image war älter als die Produktion. `mfa_recovery_code_sets`, `mfa_recovery_codes`, `scim_tokens`, `scim_users` und die Spalte `one_time_tokens.expires_at` fehlten dort, die Daten dieser Tabellen wurden beim Test nicht eingespielt. Das ist ein Versionsunterschied der Testumgebung, kein Backup-Fehler, wurde aber nicht gegen ein neues Supabase-Cloud-Projekt geprüft.

## Aktueller lokaler Restore-Test 2026-11-15

- Den aktuellen `public`-Stand der lokalen Supabase-Instanz in einen temporären Dump exportiert und dessen SHA-256-Prüfsumme berechnet; Dump-Inhalt und Schlüssel wurden nicht ausgegeben.
- `scripts/restore-supabase-public.ps1` ausschließlich gegen den lokalen Loopback-Postgres-Endpunkt ausgeführt. Vor dem Restore wurden die Tabellenzeilenzahlen mit dem Dump verglichen; bei Abweichung hätte das Skript abgebrochen.
- Transaktionaler Restore erfolgreich: 33 Tabellen, 0 Zeilenabweichungen; 970 Rechte-Einträge vor/nachher identisch; RLS 33/33; 85 Policies. Es waren keine Auth-Trigger oder Realtime-Tabellen außerhalb von `public` wiederherzustellen.
- Der temporäre Dump wurde anschließend entfernt. Auth-Schema und Auth-Testkonto wurden vom `public`-Restore nicht verändert.
- Das ist ein lokaler Funktions-/Restore-Nachweis, kein frisches externes Backup und kein aktueller Produktions-Restore-Nachweis. Provider-Backups/PITR und getrennte, verschlüsselte Sicherungsmedien bleiben separat erforderlich.

## Gemessener lokaler Restore-Test 2026-11-17

- Ein neuer temporärer `public`-Dump und Rechte-Dump wurden gegen den lokalen Loopback-Postgres erstellt.
- `scripts/restore-supabase-public.ps1` wurde mit `host.docker.internal:54322` ausgeführt; der Docker-Container wurde über das lokale Host-Netzwerk verbunden.
- Der vollständige Skriptlauf dauerte 55,57 Sekunden.
- Ergebnis: 33 Tabellen, 0 Zeilenabweichungen, Rechte 970/970 identisch, RLS 33/33 und 85 Policies.
- Temporäre Dump- und Vorab-Restore-Dateien wurden danach gezielt entfernt.
- Dieser Nachweis ergänzt die RTO-Schätzung, ersetzt aber weder ein externes, verschlüsseltes Backup noch einen Produktions-Restore.

## Isolierter Restore-Regressionstest 2026-12-05

- `npm run test:local-public-restore` startet einen eigenen, kurzlebigen PostgreSQL-17-Container mit einem freien dynamischen Hostport und ausschließlich synthetischen Testzeilen. Es wird weder das konfigurierte Supabase-Projekt noch der persistente lokale Supabase-Stack verwendet.
- Zuerst wird nach Erstellung des Dumps eine zusätzliche Zeile eingefügt. `scripts/restore-supabase-public.ps1` muss wegen abweichender Live-/Backup-Zeilenzahl abbrechen; danach bestätigt der Test, dass alle drei Zeilen im Testziel unverändert sind.
- Danach wird die Testzeile entfernt und derselbe Dump wiederhergestellt. Ergebnis: eine Tabelle, 0 Zeilenabweichungen, Rechte 8/8 unverändert, RLS aktiviert und `restore_probe_read` erhalten. Eine eigene nicht privilegierte Rolle sieht vor und nach beiden Testfällen ausschließlich Zeile 1; damit wird die Policywirkung statt nur der Katalogmetadaten geprüft. Die erwarteten zwei synthetischen Zeilen sind vorhanden. Container, Backup-Dateien und Vorab-Dumps werden im `finally`-Block entfernt.
- Der Lauf deckte einen Fehler auf, wenn das Wiederherstellungsskript keine zusätzlichen Grants, Auth-Trigger oder Realtime-Tabellen nachstellen musste: `WriteAllLines` erhielt ein Null-Array. `scripts/restore-supabase-public.ps1` normalisiert diesen leeren Fall nun auf ein typisiertes leeres Array.
- Dies ist ein reproduzierbarer Test des `public`-Schema-Restorepfads und seiner Zeilenzahl-Sperre. Er testet weder Auth-/Storage-Daten noch ein vollständiges Projektbackup, PITR, Provider-RPO/RTO oder Production; 12.07 bleibt teilweise und 08.06 offen.

## In-Place-Restore von `public` (scripts/restore-supabase-public.ps1)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\restore-supabase-public.ps1 -DbHost "<HOST>" -DbUser "postgres.<REF>" -BackupDir "F:\CloseFlow-Backups\backup-<timestamp>"
```

- Bricht ab, wenn die Live-Zeilenzahlen vom Backup abweichen; erstellt vorher Sicherheits-Dumps (`pre-restore-*.sql`).
- Restore läuft in einer Transaktion (Fehler = Rollback). Auth-Daten werden nicht erneut eingespielt.
- Wichtig: Der Dump nutzt `--no-privileges`. Nach `DROP SCHEMA public CASCADE` fehlen alle Grants; das Skript stellt sie aus einem Schema-Dump mit Rechten wieder her und vergleicht sie danach.
- Dry-Run lokal: 37 Tabellen, 0 Zeilenabweichungen, Rechte 1149/1149 identisch, RLS 37/37, 84 Policies.
- Production-Lauf 2026-10-19 (Backup `backup-20261019-203016`, Free-Plan): 37 Tabellen, 0 Zeilenabweichungen, Rechte 1096/1096 identisch, RLS 37/37, 84 Policies. Danach: `/api/health` 200, `/login` 200, `/api/leads` ohne Session 401, PostgREST mit Publishable Key liefert `[]` (RLS greift, keine Permission-Fehler). Nicht erneut getestet: Login mit echtem Konto und authentifizierte Lead-Liste.

## Restore in ein neues, leeres Projekt (scripts/restore-supabase-fresh.ps1)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\restore-supabase-fresh.ps1 -DbHost "<HOST>" -DbUser "postgres.<TEST-REF>" -BackupDir "<Laufwerk>:\CloseFlow-Backups\backup-<timestamp>" [-PrivilegesFile "<Datei>"]
```

- Lehnt Production und nicht-leere Ziele ab, verifiziert vor jeder Änderung alle gelisteten Backupdateien gegen SHA-256, fragt das Passwort verdeckt ab, spielt auth-Daten und public je in einer Transaktion ein, danach Vergleich der Zeilenzahlen.
- Tabellenrechte kommen aus `public-privileges.sql` (neue Backups ab 2026-10-20). Für ältere Backups per `-PrivilegesFile` angeben; `-GrantsOnly` wendet nur die Rechte an.
- Testlauf 2026-10-20 (Backup `backup-20261020-132228`, neues leeres Free-Projekt, Region eu-central-1): auth 26 Tabellen/212 Zeilen und public 37 Tabellen/5.061 Zeilen, jeweils 0 Abweichungen; RLS 37/37; 84 Policies; 0 verwaiste Verweise. Rechte-Einträge 1096 (identisch zu Production), erst nach Anwendung der Rechte-Datei. Ohne sie waren es 305, weil der Dump mit `--no-privileges` erstellt wird.
- Die MFA-Recovery- und SCIM-Tabellen aus dem Auth-Befund wurden hier erstmals gegen ein echtes Cloud-Projekt wiederhergestellt (alle 26 auth-Tabellen ohne Abweichung).
- Nicht getestet: Login mit einem wiederhergestellten Konto, App gegen das Testprojekt, Migrations-Ledger.

## Backup 2026-10-25

- `backup-20261025-213910` (nach den Live-Tests, Storage-Bucket leer) erstellt; `verify-supabase-backup.ps1` erfolgreich (5/5 Dateien, SHA-256). Nach Angabe des Nutzers auf den zweiten Stick kopiert und dort geprüft; der Stand `backup-20261020-173444` wurde entfernt. Die Prüfung auf dem zweiten Stick wurde nicht von mir gesehen.

## Offen

- **Zweite Kopie und Schlüssel:** Erledigt laut Nutzer (2026-10-27): die verschlüsselten Sticks werden getrennt gelagert und die Wiederherstellungsschlüssel separat aufbewahrt. Frühere Prüfsummen-Evidenz zur zweiten Kopie steht oben.
- Wöchentlicher Rhythmus: Samstag gegen 22:00 Uhr vereinbart. Der Kalendereintrag selbst ist noch nicht angelegt.
- Aufräumen erledigt am 2026-10-22: Auf beiden Sticks liegt nur noch `backup-20261020-173444`. Bei jedem neuen Backup ältere Stände entfernen.
- Bei Pro-Upgrade: Provider-Backups und Restore-Test über das Dashboard zusätzlich nutzen.
