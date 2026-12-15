# Disaster-Recovery und Rollback

Ergänzt `backup-restore.md` und `incident-plan.md`.

## Ziele (ehrlich, aktueller Stand)
| Ziel | Wert | Begründung |
|---|---|---|
| RPO (maximaler Datenverlust) | bis 7 Tage | manuelles Backup wöchentlich, Supabase Free ohne Provider-Backups |
| RTO (Wiederherstellungszeit) | ca. 4 Stunden | Restore-Skripte lokal getestet, Dauer gegen Produktion nicht gemessen |

Die Ziele sind Planwerte. Das RPO setzt ein erfolgreiches wöchentliches Backup voraus. Die RTO wurde für einen vollständigen Produktions-Wiederanlauf noch nicht gemessen. Vor echten Kunden müssen die Ziele anhand der Daten und Geschäftsprozesse bewertet und die Sicherungsfrequenz sowie der Wiederanlauf abgenommen werden. Point-in-Time-Recovery ist eine kostenpflichtige Option. Die Entscheidung bleibt bis zur konkreten Betriebsanforderung offen.

## Szenarien
1. **Fehlerhaftes Deployment:** in Vercel → Deployments das letzte gute Deployment wählen → „Promote to Production“. Dauer Minuten. Datenbank bleibt unverändert.
2. **Fehlerhafte Migration:** Wartungsmodus einschalten (`docs/maintenance-mode.md`), Zustand sichern und eine Gegenmigration oder isolierte Wiederherstellung vorbereiten. Vor einem In-Place-Restore Unterschiede und mögliche Datenverluste bewerten und die Wiederherstellung bewusst freigeben.
3. **Datenverlust oder Manipulation:** Wartungsmodus, Backup prüfen, Restore in neues Projekt (`scripts/restore-supabase-fresh.ps1`), Umgebungsvariablen in Vercel umstellen, Redeploy.
4. **Secret-Leak:** `incident-plan.md`, Abschnitt 5.
5. **Ausfall Anbieter (Vercel/Supabase):** Statusseiten beobachten, Wartungsseite/Kommunikation; kein automatisches Failover vorhanden.

## Wiederanlaufreihenfolge

1. Vorfall einstufen, Wartungsmodus aktivieren und Schreibzugriffe begrenzen. Zeitpunkt, betroffene Systeme und verfügbare Sicherungen festhalten.
2. Protokolle und den aktuellen Datenzustand sichern. Prüfsummen, Zeitstempel und Zugriff auf die getrennte Sicherung kontrollieren. Die jüngste geeignete Sicherung auswählen.
3. Datenbank nach Möglichkeit in einer isolierten Zielumgebung wiederherstellen. Tabellen, Zeilenzahlen, Rollen, RLS, Funktionen und benötigte Trigger prüfen. Authentifizierung, Storage und externe Integrationen gesondert bewerten.
4. Bei einem neuen Ziel die freigegebenen Verbindungsdaten und Secrets in der Zielumgebung setzen. Bei Verdacht auf einen Schlüsseldiebstahl zuerst betroffene Schlüssel nach dem Incident-Plan rotieren.
5. Anwendung mit passender Datenbankversion bereitstellen. Health-Check, Anmeldung mit MFA, Mandantentrennung sowie zentrale Lese- und Schreibabläufe mit synthetischen Konten prüfen. Zahlungs- und Mailaktionen nur in dafür vorgesehenen Testumgebungen prüfen.
6. Ergebnis und mögliche Datenlücke mit dem Betreiber bewerten. Wartungsmodus erst nach Freigabe und erfolgreichen Prüfungen beenden. Bei Fehlern im Wartungsmodus bleiben und zum gesicherten Stand zurückkehren.
7. Zeiten, Datenstand, Prüfergebnisse und Entscheidungen im Vorfallbericht festhalten. RPO und RTO anhand der Messung aktualisieren.

## Tests
- Restore-Test lokal: 2026-10-19 und transaktionaler `public`-Restore am 2026-11-15 (33 Tabellen, 0 Zeilenabweichungen, Rechte identisch, RLS 33/33; Details in `backup-restore.md`).
- Gemessener transaktionaler `public`-Restore am 2026-11-17 lokal gegen Loopback: 55,57 Sekunden bis zum Abschluss, 33 Tabellen, 0 Zeilenabweichungen, Rechte 970/970 identisch, RLS 33/33 und 85 Policies.
- **OFFEN:** halbjährlicher Restore-Test mit extern getrenntem Backup, Produktions-Restore und zeitgemessene Rollback-Übung auf Vercel nach Wartungsmodus.
