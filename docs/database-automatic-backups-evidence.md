# Nachweis: automatische Datenbanksicherungen

Stand: 2026-12-11
Kontrolle: 02.13 – Automatische Datenbank-Backups

## Verifizierter Projektzustand

- Supabase Management-Auskunft: Projekt `closeflow`, Referenz `itqzelpofshmzeajvmma`, Status `ACTIVE_HEALTHY`, Region `eu-central-1`, PostgreSQL `17.6.1.121`.
- Die zugeordnete Organisation `jhandersch` meldet `free` / `tier_free`.
- Supabase dokumentiert automatische tägliche Datenbank-Backups für Pro-, Team- und Enterprise-Projekte. Für Free empfiehlt der Anbieter regelmäßige `supabase db dump`-Exporte und Off-site-Kopien.
- Read-only Management-API-Prüfung am 2026-12-10 bestätigt Organisation `jhandersch` weiterhin mit `free` / `tier_free`; das Projekt ist `ACTIVE_HEALTHY`. PITR ist laut aktueller Dokumentation ein kostenpflichtiges Add-on für Pro/Team/Enterprise und auf allen Compute-Größen verfügbar. Ein Small-Compute-Minimum aus einer älteren Dokumentationsfassung gilt nicht mehr. Die 7-Tage-Variante kostet laut aktueller Preistabelle ungefähr 100 USD/Monat; PITR wird stundenweise berechnet und ist ausdrücklich nicht im Spend Cap enthalten. Das Add-on ist für das vorliegende Free-Projekt nicht verfügbar/aktiviert.
- Datenbank-Backups enthalten keine Storage-Objektbytes, sondern nur deren Datenbankmetadaten. Eine vollständige Sicherung muss Storage-Inhalte zusätzlich exportieren/sichern.

Quellen, am 2026-12-10 geprüft: [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups), [PITR-Kosten und Nutzung](https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery). Beide Seiten bestätigen aktuell PITR auf allen Compute-Größen; die Preisseite weist zudem aus, dass PITR nicht durch das Spend Cap begrenzt wird.

## Vorhandenes Offline-Backup

- Der zuletzt dokumentierte manuelle Lauf ist vom 2026-12-08 auf `D:\CloseFlow-Backups\backup-partial-20261208-002401`. Das damalige Protokoll erfasst fünf SQL-Dateien mit gültigen Manifestprüfsummen und ein separates ZIP-Archiv der zwei privaten Storage-Objekte (64 Byte), ebenfalls CRC-/SHA-256-geprüft. `D:` ist exFAT, somit ohne NTFS-ACLs; der BitLocker-Status war damals laut Nutzer vollständig verschlüsselt/geschützt. Dieser Lauf ist ausdrücklich als **partiell** bezeichnet und kein regelmäßiger/automatischer Backupnachweis.
- Bei der erneuten Prüfung am 2026-12-09 war `D:` durch BitLocker gesperrt. Das Medium und die Dateien konnten nicht erneut geprüft werden; der 2026-12-08-Befund bleibt daher ein historischer, dokumentierter Nachweis, kein aktueller Live-Check.
- Das angeschlossene Laufwerk F: enthielt unter `F:\CloseFlow-Backups` genau den Ordner `backup-20261025-213910`.
- Am 2026-12-09 wurde `scripts/verify-supabase-backup.ps1` gegen diesen Ordner ausgeführt. Ergebnis: Prüfsumme OK für `public.sql`, `auth-data.sql`, `storage-metadata.sql`, `migrations-ledger.sql` und `public-privileges.sql` (5/5).
- Das bestätigt nur, dass die fünf Dateien mit dem lokalen SHA-256-Manifest übereinstimmen. Es bestätigt weder Aktualität noch Herkunft/Authentizität, Erreichbarkeit der getrennten Kopie, sichere Lagerung oder erfolgreiche Wiederherstellung.
- Die Verifikation der tatsächlichen BitLocker-Verschlüsselung und des Schutzstatus dieses Volumes konnte am 2026-12-09 wegen einer hängenden Windows-BitLocker-Abfrage nicht abgeschlossen werden. Das Repo-Skript fordert diesen Status vor künftigen Sicherungen an; der heutige Status dieses vorhandenen Mediums bleibt unbestätigt.
- Der letzte dokumentierte Stand vom 2026-12-08 ist ein manueller Einzel- und Teilsnapshot; der ältere Stand auf F: ist vom 2026-10-25. Keiner dieser Einzelnachweise belegt tägliche oder automatisch erzeugte Sicherungen.

## Bewertung

**Status: Offen.** Die Sicherheitsanforderung verlangt eine tägliche oder häufigere automatische Sicherung mit definiertem und belegtem RPO. Der aktuelle Free-Tarif erfüllt das durch Provider-Backups nicht. Das vorhandene manuelle Backup bietet keinen belegten automatischen RPO und kann ohne neuen Restore-Test keine Wiederherstellbarkeit des aktuellen Produktionsstands beweisen.

Repository-Prüfung 2026-12-10 fand keinen geplanten Exportjob in GitHub Actions; CI enthält nur den statischen Backup-/Restore-Safety-Contract. Das vorhandene `backup-supabase.ps1` bleibt ein manuell zu startender Bedienerlauf. Ein Betriebssystem-Task wurde nicht geprüft. Der isolierte Container-Restore-Test wurde erneut angefordert, konnte aber wegen fehlendem Docker-Engine-Named-Pipe `dockerDesktopLinuxEngine` nicht starten; es wurde keine Restore-Änderung durchgeführt.

**Nachprüfung 2026-12-11:** Die vier vorhandenen Workflows (`ci.yml`, `codeql.yml`, `health-check.yml`, `release-signing.yml`) enthalten keinen geplanten Datenbank-Exportjob. `backup-supabase.ps1` fragt das Passwort interaktiv per `Read-Host` ab und ist damit kein unbeaufsichtigter Backup-Runner. `npm run test:backup-restore-safety-contract` besteht 2/2; der PowerShell-Parser meldet für sieben Backup-/Restore-Skripte null Syntaxfehler. Eine read-only Abfrage von Windows Scheduled Tasks und Volume-Metadaten wurde mit „Zugriff verweigert“ abgewiesen. Deshalb ist der aktuelle Zustand möglicher Betriebssystem-Tasks sowie der angeschlossenen/verschlüsselten Backupmedien in dieser Sitzung **nicht bestätigt**. Es wurde kein Backup gestartet und keine Datenbankverbindung verwendet.

Keine Tarifänderung oder kostenpflichtige PITR-Aktivierung wurde vorgenommen. Ein Tarif-/Kostenentscheid ist erforderlich, bevor diese Abhilfe produktiv aktiviert werden kann.

## Abnahmepfad

1. Betriebs-RPO/RTO und Aufbewahrungsfrist festlegen.
2. Entweder Supabase-Tarif mit täglichen Backups (und bei engerem RPO PITR) freigeben, oder einen automatisierten CLI-Dump mit gesicherter Ausführung, Fehleralarmierung, verschlüsselter Off-site-Kopie und Aufbewahrungs-/Löschregel betreiben.
3. Datenbank, Auth, Storage-Objektbytes, Verschlüsselungs-/Restore-Schlüssel und Provider-Secrets in den Wiederherstellungsumfang aufnehmen; Restore in isoliertem Ziel ausführen.
4. Laufzeit, Datenabweichung, Wiederherstellung der Zugriffsrechte/RLS und gemessene RPO/RTO dokumentieren; danach wiederkehrende Restore-Übungen planen.

## Technische Einschränkungen dieses Checks

- Kein neues Produktionsdump erstellt; die Verbindung/Passwort wurde nicht erneut verwendet.
- Keine Production-Daten geändert.
- Keine Restore-Aktion oder kostenpflichtige Tarif-/PITR-Änderung ausgeführt.
- Dashboard-Aufbewahrungsdetails, tatsächliche Provider-Backup-Liste und PITR-Konfiguration wurden nicht gelesen; aufgrund des Free-Tarifs sind automatische Provider-Backups laut Provider-Dokumentation nicht verfügbar.
- Windows Scheduled Tasks und aktuelle Volume-/BitLocker-Metadaten konnten am 2026-12-11 nicht gelesen werden; die früheren Zustände der Laufwerke D: und F: sind kein Ersatz für eine aktuelle Prüfung.
