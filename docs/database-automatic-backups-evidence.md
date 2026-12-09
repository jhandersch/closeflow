# Nachweis: automatische Datenbanksicherungen

Stand: 2026-12-09
Kontrolle: 02.13 – Automatische Datenbank-Backups

## Verifizierter Projektzustand

- Supabase Management-Auskunft: Projekt `closeflow`, Referenz `itqzelpofshmzeajvmma`, Status `ACTIVE_HEALTHY`, Region `eu-central-1`, PostgreSQL `17.6.1.121`.
- Die zugeordnete Organisation `jhandersch` meldet `free` / `tier_free`.
- Supabase dokumentiert automatische tägliche Datenbank-Backups für Pro-, Team- und Enterprise-Projekte. Für Free empfiehlt der Anbieter regelmäßige `supabase db dump`-Exporte und Off-site-Kopien.
- PITR ist laut aktueller Dokumentation ein kostenpflichtiges Add-on für Pro/Team/Enterprise; mindestens Small Compute ist erforderlich. Das Add-on ist für das vorliegende Free-Projekt nicht als aktiv belegt.
- Datenbank-Backups enthalten keine Storage-Objektbytes, sondern nur deren Datenbankmetadaten. Eine vollständige Sicherung muss Storage-Inhalte zusätzlich exportieren/sichern.

Quellen: [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups), [PITR-Kosten und Nutzung](https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery).

## Vorhandenes Offline-Backup

- Das angeschlossene Laufwerk F: enthielt unter `F:\CloseFlow-Backups` genau den Ordner `backup-20261025-213910`.
- Am 2026-12-09 wurde `scripts/verify-supabase-backup.ps1` gegen diesen Ordner ausgeführt. Ergebnis: Prüfsumme OK für `public.sql`, `auth-data.sql`, `storage-metadata.sql`, `migrations-ledger.sql` und `public-privileges.sql` (5/5).
- Das bestätigt nur, dass die fünf Dateien mit dem lokalen SHA-256-Manifest übereinstimmen. Es bestätigt weder Aktualität noch Herkunft/Authentizität, Erreichbarkeit der getrennten Kopie, sichere Lagerung oder erfolgreiche Wiederherstellung.
- Die Verifikation der tatsächlichen BitLocker-Verschlüsselung und des Schutzstatus dieses Volumes konnte am 2026-12-09 wegen einer hängenden Windows-BitLocker-Abfrage nicht abgeschlossen werden. Das Repo-Skript fordert diesen Status vor künftigen Sicherungen an; der heutige Status dieses vorhandenen Mediums bleibt unbestätigt.
- Das Datum 2026-10-25 ist älter als der dokumentierte wöchentliche Rhythmus. Eine tägliche oder automatisch erzeugte Sicherung ist damit nicht belegt.

## Bewertung

**Status: Offen.** Die Sicherheitsanforderung verlangt eine tägliche oder häufigere automatische Sicherung mit definiertem und belegtem RPO. Der aktuelle Free-Tarif erfüllt das durch Provider-Backups nicht. Das vorhandene manuelle Backup bietet keinen belegten automatischen RPO und kann ohne neuen Restore-Test keine Wiederherstellbarkeit des aktuellen Produktionsstands beweisen.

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
