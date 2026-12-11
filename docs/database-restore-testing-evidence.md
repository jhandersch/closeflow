# Nachweis: regelmäßige Datenbank-Restore-Tests

Stand: 2026-12-11
Kontrolle: 02.14 – Regelmäßige Restore-Tests

## Bisheriger erfolgreicher isolierter Test

Der zuletzt dokumentierte erfolgreiche Lauf ist `npm run test:local-public-restore` vom 2026-12-06. Er startet einen kurzlebigen PostgreSQL-17-Container mit ausschließlich synthetischen Testdaten. Die Regression prüft sowohl eine absichtliche Live-/Backup-Zeilenabweichung (Restore muss ohne Zieländerung abbrechen) als auch den passenden Wiederherstellungsfall. Der dokumentierte erfolgreiche Restore ließ Zeilen, 8/8 Rechte, RLS und Policy ohne Abweichung zurück. Es wurden weder Production noch der persistente lokale Supabase-Stack verwendet.

## Wiederholung am 2026-12-09

- `npm run test:backup-restore-safety-contract`: **bestanden 2/2**. Diese Contracts sichern Destruktivschutz und die Trennung von Traffic-Rollback und Datenbank-Restore, führen aber selbst keinen Datenbank-Restore aus.
- `npm run test:local-public-restore` im normalen Lauf: vor den Restore-Assertions mit `permission denied` am Docker-Engine-Pipe abgebrochen.
- Wiederholung mit Docker-Zugriff: Docker Desktop antwortete auf `/_ping` mit HTTP 500. PostgreSQL-Container und Restore-Assertions konnten daher nicht verlässlich ausgeführt werden.
- Nachprüfung am 2026-12-11: `docker.exe info --format '{{.ServerVersion}}'` kann die Pipe `dockerDesktopLinuxEngine` nicht öffnen („Das System kann die angegebene Datei nicht finden“). Der Container-Test wurde deshalb nicht erneut gestartet. `npm run test:backup-restore-safety-contract` besteht weiterhin 2/2; diese Contract-Tests ersetzen keinen laufenden Restore.
- Die beiden temporären, leeren Probe-Ordner aus diesen Läufen wurden nach absolutem Pfad-/Inhaltscheck aus `%TEMP%` entfernt. Ein älteres Verzeichnis vom 2026-12-05 wurde nicht verändert.
- Kein Produktionssystem, keine bestehende Datenbank, kein echtes Backup und keine Kundendaten wurden verändert oder wiederhergestellt.

## Bewertung

**Status: Teilweise.** Ein früherer synthetischer Restore-Test besteht als Implementierungsnachweis, aber der aktuelle Wiederholungslauf ist durch den Docker-Engine-Fehler blockiert. Ein regelmäßiger, terminierter Restore-Drill ist nicht eingerichtet. Der Test umfasst nur das `public`-Schema und keine vollständige Wiederherstellung von Auth, Storage-Objektbytes oder Provider-Konfiguration. RPO/RTO wurden nicht für einen vollständigen Wiederherstellungsfall gemessen.

Es wurden weder Production-Verbindungen noch vorhandene Backupdaten verwendet oder verändert.

## Abnahmepfad

1. Docker-Desktop-Engine reparieren und den isolierten Test erneut bis zu beiden Assertions ausführen.
2. Regelmäßigen Restore-Drill mit Verantwortlichkeit und Ergebnisarchivierung festlegen.
3. Ein vollständiges Backup (DB, Auth, Storage-Objekte, Schlüssel und erforderliche Provider-Konfiguration) in einem isolierten Ziel wiederherstellen.
4. Datenabweichungen, RLS/Grants, Anmelde-/MFA-Funktionen, Storage-Dateien, Laufzeit sowie gemessene RPO/RTO dokumentieren.

## Verknüpfte Runbooks

- [`backup-restore.md`](./backup-restore.md)
- [`disaster-recovery.md`](./disaster-recovery.md)
