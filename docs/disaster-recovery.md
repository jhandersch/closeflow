# Disaster-Recovery und Rollback

Ergänzt `backup-restore.md` und `incident-plan.md`.

## Ziele (ehrlich, aktueller Stand)
| Ziel | Wert | Begründung |
|---|---|---|
| RPO – aktueller Stand | bis 7 Tage, nur wenn der Wochenlauf gelingt | manuelles Backup; Supabase-Free-Projekte haben keine automatischen DB-Backups |
| RPO – tägliche Backups | höchstens etwa 24 Stunden Backup-Abstand | Supabase Pro enthält tägliche Backups mit sieben Tagen Aufbewahrung; Wiederherstellungspunkt und erfolgreiche Läufe müssen im Dashboard geprüft werden |
| RPO – Ziel mit PITR | höchstens zwei Minuten laut Anbieterbeschreibung | kostenpflichtiges PITR-Add-on, Aufbewahrung konfigurieren und letzten Wiederherstellungspunkt verifizieren; noch nicht aktiviert oder kostenmäßig freigegeben |
| RTO – vorläufiges Ziel | höchstens 4 Stunden | organisatorischer Zielwert, keine vollständige Wiederherstellung gegen Produktion gemessen |

**Vor echten Kunden:** automatisierte Provider-Backups und eine erfolgreiche Wiederherstellungsübung nachweisen. Supabase dokumentiert tägliche Backups für Pro mit sieben Tagen Aufbewahrung; PITR ist ein separates Add-on und nicht in Pro enthalten. Die offizielle [PITR-Preistabelle](https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery) nennt derzeit etwa 100 USD/Monat bei sieben Tagen Wiederherstellungsfenster. Tarif-/Add-on-Änderung ist nicht freigegeben. Bis zur Aktivierung, Kostenfreigabe und Übung bleibt NO-GO. Die Supabase-Datenbankbackup-Dokumentation weist außerdem darauf hin, dass Storage-Dateiobjekte nicht im Datenbankbackup enthalten sind ([Backups](https://supabase.com/docs/guides/platform/backups)).

## Szenarien
1. **Fehlerhaftes Deployment:** Wartungsmodus aktivieren, danach in Vercel das unmittelbar vorherige Production-Deployment auswählen und per Rollback den Traffic zurückleiten. Das Projektteam nutzt Hobby; laut [Vercel-Rollback-Dokumentation](https://vercel.com/docs/deployments/rollback-production-deployment) ist dort nur der direkt vorherige Production-Stand verfügbar. Das Rollback schaltet Traffic um, baut nicht neu und macht keine Datenbankmigration rückgängig. Mit `vercel rollback status` den Abschluss prüfen; danach Custom-Domain-Aliase, `/api/health` (200), `/login` (200), geschützte API-Routen (401 ohne Sitzung) und aktuelle 5xx-Logs prüfen. Wartungsmodus erst nach erfolgreichem Smoke-Test deaktivieren.
2. **Fehlerhafte Migration:** Wartungsmodus einschalten (`docs/maintenance-mode.md`), Gegenmigration schreiben oder `public` aus dem letzten Backup wiederherstellen (`scripts/restore-supabase-public.ps1`), Daten seit Backup neu erfassen lassen, Wartungsmodus aus.
3. **Datenverlust oder Manipulation:** Incident-Verantwortliche aktivieren, Schreibzugriffe durch Wartungsmodus stoppen und relevante Provider-/Anwendungslogs sichern. Backupordner und getrennte Kopie prüfen (`protect-backup-directory.ps1`, danach `verify-supabase-backup.ps1`); Recovery-Zeitpunkt anhand des dokumentierten RPO auswählen. In ein neues, isoliertes Supabase-Projekt wiederherstellen (`restore-supabase-fresh.ps1`), Datenbank/Auth-Abgleich und RLS/Grants/Policies prüfen, Storage-Objekte separat wiederherstellen und Stichprobe laden. Secrets aus dem Secret-Inventar neu bereitstellen, Environment-Variablen setzen, App deployen und Login, Workspace-/Tenant-Isolation, API, Cron sowie Webhook testen. Erst nach fachlicher Freigabe und RPO/RTO-Protokoll Traffic umstellen; das alte Projekt zunächst unverändert erhalten.
4. **Secret-Leak:** `incident-plan.md`, Abschnitt 5.
5. **Ausfall Anbieter (Vercel/Supabase):** Statusseiten beobachten, Wartungsseite/Kommunikation; kein automatisches Failover vorhanden.

## Tests
- Restore-Test lokal: 2026-10-19 und transaktionaler `public`-Restore am 2026-11-15 (33 Tabellen, 0 Zeilenabweichungen, Rechte identisch, RLS 33/33; Details in `backup-restore.md`).
- Gemessener transaktionaler `public`-Restore am 2026-11-17 lokal gegen Loopback: 55,57 Sekunden bis zum Abschluss, 33 Tabellen, 0 Zeilenabweichungen, Rechte 970/970 identisch, RLS 33/33 und 85 Policies.
- Vercel-Read-only-Inventar 2026-12-04: Hobby-Team `jhandersch's projects`; die fünf jüngsten Production-Deployments sind `READY`, das jüngste hängt an `main`. Das belegt verfügbare Production-Historie, aber keine ausgeübte Traffic-Rückschaltung.
- **OFFEN:** Rollback-Übung auf Vercel nach Wartungsmodus, geübte Alias-/Health-/Auth-Nachprüfung, Restore aus extern getrennter Sicherung und bestätigte Recovery-Ziele. Kein Vercel-Rollback wurde ausgelöst.

## Wiederherstellungsübung und Messprotokoll

Eine vollständige Übung ist mindestens vierteljährlich sowie nach Änderungen an Backupformat, Auth-Schema, Storage-Konzept oder Restore-Skripten durchzuführen. Bis eine sichere, isolierte Testumgebung verfügbar ist, gilt die Übung als offen. Kein Produktions-Restore ist Teil der Übung.

Für jede Übung protokollieren: Datum und verantwortliche Person; Backupzeitpunkt und Prüfsummenstatus; isoliertes Zielprojekt; tatsächlich erreichter Wiederherstellungspunkt; Start-/Endzeit; Datenbanktabellen, Zeilenabweichungen, Grants/RLS/Policies; Auth-Test ohne Ausgabe von Passwort- oder MFA-Geheimnissen; Storage-Dateiobjekte und Stichproben-Download; App-Health, Login, Workspace-/Tenant-Isolation, Cron-/Webhook-Konfiguration; gemessene RPO/RTO; Fehler, Korrekturmaßnahmen und Freigabe. Secrets werden aus dem Backup-/Runbook separat anhand des Secret-Inventars provisioniert, niemals in dieses Protokoll geschrieben.

| Übungsdatum | Backupzeitpunkt / Hashprüfung | isoliertes Ziel | gemessene RPO | gemessene RTO | DB/Auth/Storage + Smoke-Tests | Abweichungen / Maßnahme | Prüfer/Freigabe |
|---|---|---|---|---|---|---|---|
| Noch keine aktuelle Gesamtrestore-Übung | — | — | — | — | DB/Auth/Storage-Gesamttest offen | Vor Kundenbetrieb terminieren und durchführen | — |
