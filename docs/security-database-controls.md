# Datenbanksicherheit

Stand 2026-12-15. Die Nummern entsprechen den 16 Punkten der zweiten Kategorie der Sicherheitsliste. Die Nachweise unterscheiden Anbieterzusagen, Production-Konfiguration und lokale Tests.

| Punkt | Stand und Nachweis |
|---|---|
| 2.1 Verschlüsselung ruhender Daten | Teilweise. Supabase dokumentiert AES-256 für Datenträger und HSM-geschützte Schlüssel. Die Anbieterzusage ist kein eigenständiger Test des verwalteten Datenträgers. Lokale SQL-Exporte enthalten Klartext und müssen auf verschlüsselten Medien liegen. [Supabase-Sicherheit](https://supabase.com/security) und [DPA](https://supabase.com/legal/customer-resources/data-processing-addendum). |
| 2.2 TLS | Teilweise. Remote-Backup und Restore verlangen jetzt `verify-full` mit dem Projekt-CA-Zertifikat. Auch direkte Node-Postgres-Verbindungen in den vorhandenen Prüfskripten verlangen Zertifikatsprüfung. Der lokale Test bestätigt TLS und weist falschen Hostnamen sowie unbekannte CA ab. Die serverseitige SSL-Erzwingung im Production-Dashboard ist noch zu bestätigen. HTTPS der Anwendung bleibt ein eigener Nachweis. |
| 2.3 Datenbankrechte | Abgeschlossen für geprüfte Anwendungspfade. Production-Grants und RLS wurden in den Migrationen 20261215051424 und 20261215054154 eingeschränkt. Interne Tabellen sind für Clientrollen gesperrt. Die lokale Rollen- und Legacy-Matrix bestanden. Der Service-Role-Zugang bleibt privilegiert und wird serverseitig verwendet. |
| 2.4 Getrennte Datenbankkonten | Teilweise. Supabase trennt `anon`, `authenticated`, `service_role` und `postgres`. Dedizierte, eingeschränkte Konten für sämtliche administrativen und automatisierten Direktzugriffe sind noch nicht nachgewiesen. |
| 2.5 Kein öffentlicher Datenbankzugang | Offen. Der gehostete Postgres-Zugang ist über Anbieter-Endpunkte erreichbar. Netzwerkzugriff und die tatsächlich benötigten Verbindungen vor einer Einschränkung klären. |
| 2.6 Private Netzwerkverbindungen | Offen. Private Netzwerkverbindungen sind für die gehostete Architektur nicht eingerichtet. Anbieteroptionen und Kosten vor einer Entscheidung prüfen. |
| 2.7 Parametrisierte Abfragen | Teilweise. Die App verwendet Supabase-Abfragen und RPC-Argumente. Die lokalen Datenbanktests verwenden gebundene Parameter. Eine vollständige Abnahme aller individuellen SQL-Funktionen und dynamischen SQL-Stellen fehlt. |
| 2.8 Serverseitige Eingabevalidierung | Teilweise. Verträge für Profil, Einladungen, Rollen, Leads, Importe, Kalender, Abrechnung und Dateien sowie Größenlimits bestehen. 14 ausgewählte Tests einschließlich Audit-Aufbewahrung, Backup und TLS bestanden am 2026-12-15. Die Abdeckung aller Schreibwege bleibt offen. |
| 2.9 Mandantentrennung | Abgeschlossen für die geprüften Pfade. Lokale RLS-Matrix über 20 mandantenfähige Tabellen, Leak-Check mit 34 Fremdmandanten-Fixtures und Rollen-API-Matrix bestanden. Production-Helfer prüfen aktuelle Mitgliedschaft und privilegiertes AAL2. |
| 2.10 Row-Level Security | Abgeschlossen für die geprüften Anwendungstabellen. Legacy-Grants und Policies wurden in Production eingeschränkt und im Katalog bestätigt. Lokale RLS-, Legacy- und privilegierte Rollenmatrizen bestanden. Neue Tabellen und Funktionen müssen in die Prüfungen aufgenommen werden. |
| 2.11 Sensible Felder | Teilweise. Anbieter verschlüsselt Datenträger. Eine Feldklassifizierung mit Entscheidung zu zusätzlicher Anwendungsschicht und Schlüsselverwaltung ist für alle sensiblen Felder noch abzunehmen. |
| 2.12 Datenbankschlüssel | Teilweise. Servergeheimnisse und Rotation sind in der Security-Policy beschrieben. Nachweis der regelmäßigen Rotation und Verantwortlichkeit für alle Schlüssel steht aus. |
| 2.13 Automatische Backups | Offen. Der kostenlose Plan hat laut Anbieter keine automatischen täglichen Backups. Das Projekt hat ein manuelles Backup-Skript mit Prüfsummen und getrennten verschlüsselten Kopien. Ein verlässlich laufender Automatismus ist nicht eingerichtet. [Supabase-Backups](https://supabase.com/docs/guides/platform/backups). |
| 2.14 Regelmäßige Restore-Tests | Teilweise. Frühere lokale Wiederherstellung mit 33 Tabellen und 55,57 Sekunden ist dokumentiert. Am 2026-12-15 bestand ein zusätzlicher Test des echten `public`-Restore-Skripts in einem isolierten Postgres-Container. Zeilen, Rechte, RLS und Auth-Trigger blieben erhalten. Wiederkehrende Durchführung mit einer getrennten Sicherung steht aus. |
| 2.15 Kritische Datenbankzugriffe | Teilweise. Audit-Ereignisse für kritische Änderungen einschließlich Mitgliedsentzug sind vorhanden und lokal getestet. Vollständigkeit kritischer Lesezugriffe und Anbieterprotokolle bleibt zu bestätigen. |
| 2.16 Aufbewahrung und Löschung | Teilweise. Für Audit-Logs gelten zwölf Monate und eine begrenzte Bereinigungsfunktion. Für weitere Datenklassen sind Fristen, Löschabläufe und Betriebskontrollen noch festzulegen. |

## TLS für Backup und Restore

Das Projektzertifikat im Supabase-Dashboard unter **Database Settings → SSL Configuration** herunterladen und lokal speichern. Die Skripte erwarten den PEM-Pfad über `-DbRootCertificate` oder die Umgebungsvariable `CLOSEFLOW_DB_ROOT_CERT`. Docker bindet die Datei schreibgeschützt ein. Für entfernte Hosts ohne Zertifikat brechen die Skripte ab. Lokale Loopback- und Docker-Host-Verbindungen bleiben für die Entwicklungsumgebung ohne TLS möglich.

```powershell
./scripts/backup-supabase.ps1 -DbHost "<SESSION-POOLER-HOST>" -DbUser "<BENUTZER>" -DbRootCertificate "<PFAD-ZUR-CA.crt>"
```

Für die Node-Prüfskripte muss `CLOSEFLOW_DB_ROOT_CERT` auf dieselbe Datei zeigen. Keine Zertifikatsprüfung abschalten. Die Production-Verbindung mit dem tatsächlichen Projektzertifikat wurde bei dieser Änderung nicht ausgeführt.

## Lokale Nachweise

```powershell
npm run test:database-tls-contract
npm run test:local-postgres-tls
npm run test:local-public-restore
```

Die beiden Docker-Tests verwenden ausschließlich das bereits vorhandene Image `postgres:17` mit kurzlebigen Containern. Der TLS-Test prüft einen gültigen Server, einen falschen Hostnamen und eine unbekannte CA. Der Restore-Test führt das vorhandene Restore-Skript auf einer synthetischen Datenbank aus. Er prüft Zeilenzahlen, Rechte, RLS und einen Auth-Trigger. Der Test umfasst keinen vollständigen Supabase- oder Storage-Restore.

Der Restore-Test deckte auf, dass Auth-Trigger mit unqualifiziert ausgegebenen Funktionsnamen verloren gehen konnten. Die Wiederherstellung ermittelt solche Trigger jetzt über die Funktions-OID und gibt die Definition mit qualifiziertem Namen aus. Der erneute Test bestand. Für den Ablauf mit externen Kopien siehe [Backup und Restore](backup-restore.md) und [Notfallwiederherstellung](disaster-recovery.md).

Quelle zur Zertifikatsprüfung ist die [Supabase-Dokumentation zur SSL-Erzwingung](https://supabase.com/docs/guides/platform/ssl-enforcement).
