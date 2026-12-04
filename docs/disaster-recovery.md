# Disaster-Recovery und Rollback

Ergänzt `backup-restore.md` und `incident-plan.md`.

## Ziele (ehrlich, aktueller Stand)
| Ziel | Wert | Begründung |
|---|---|---|
| RPO (maximaler Datenverlust) | bis 7 Tage | manuelles Backup wöchentlich, Supabase Free ohne Provider-Backups |
| RTO (Wiederherstellungszeit) | ca. 4 Stunden | Restore-Skripte lokal getestet, Dauer gegen Produktion nicht gemessen |

**Vor echten Kunden:** Supabase Pro mit Point-in-Time-Recovery, dann RPO Minuten. Bis dahin NO-GO laut Release-Matrix.

## Szenarien
1. **Fehlerhaftes Deployment:** Wartungsmodus aktivieren, danach in Vercel das unmittelbar vorherige Production-Deployment auswählen und per Rollback den Traffic zurückleiten. Das Projektteam nutzt Hobby; laut [Vercel-Rollback-Dokumentation](https://vercel.com/docs/deployments/rollback-production-deployment) ist dort nur der direkt vorherige Production-Stand verfügbar. Das Rollback schaltet Traffic um, baut nicht neu und macht keine Datenbankmigration rückgängig. Mit `vercel rollback status` den Abschluss prüfen; danach Custom-Domain-Aliase, `/api/health` (200), `/login` (200), geschützte API-Routen (401 ohne Sitzung) und aktuelle 5xx-Logs prüfen. Wartungsmodus erst nach erfolgreichem Smoke-Test deaktivieren.
2. **Fehlerhafte Migration:** Wartungsmodus einschalten (`docs/maintenance-mode.md`), Gegenmigration schreiben oder `public` aus dem letzten Backup wiederherstellen (`scripts/restore-supabase-public.ps1`), Daten seit Backup neu erfassen lassen, Wartungsmodus aus.
3. **Datenverlust oder Manipulation:** Wartungsmodus, Backup prüfen, Restore in neues Projekt (`scripts/restore-supabase-fresh.ps1`), Umgebungsvariablen in Vercel umstellen, Redeploy.
4. **Secret-Leak:** `incident-plan.md`, Abschnitt 5.
5. **Ausfall Anbieter (Vercel/Supabase):** Statusseiten beobachten, Wartungsseite/Kommunikation; kein automatisches Failover vorhanden.

## Tests
- Restore-Test lokal: 2026-10-19 und transaktionaler `public`-Restore am 2026-11-15 (33 Tabellen, 0 Zeilenabweichungen, Rechte identisch, RLS 33/33; Details in `backup-restore.md`).
- Gemessener transaktionaler `public`-Restore am 2026-11-17 lokal gegen Loopback: 55,57 Sekunden bis zum Abschluss, 33 Tabellen, 0 Zeilenabweichungen, Rechte 970/970 identisch, RLS 33/33 und 85 Policies.
- Vercel-Read-only-Inventar 2026-12-04: Hobby-Team `jhandersch's projects`; die fünf jüngsten Production-Deployments sind `READY`, das jüngste hängt an `main`. Das belegt verfügbare Production-Historie, aber keine ausgeübte Traffic-Rückschaltung.
- **OFFEN:** Rollback-Übung auf Vercel nach Wartungsmodus, geübte Alias-/Health-/Auth-Nachprüfung, Restore aus extern getrennter Sicherung und bestätigte Recovery-Ziele. Kein Vercel-Rollback wurde ausgelöst.
