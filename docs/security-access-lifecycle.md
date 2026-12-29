# Nachweise: Identität und Zugriffszyklus

Stand: 2026-12-15. Bezug: Sicherheitsliste 1.5 bis 1.16 (die Punkte 1 bis 16 der ersten Kategorie). Ein Punkt gilt erst als abgeschlossen, wenn sein geforderter Schutz und die nötigen Nachweise vorliegen. Lokale Tests und Production-Beobachtungen werden getrennt ausgewiesen. Es wurden keine kostenpflichtigen Funktionen aktiviert.

## Durchgeführte Prüfungen

- Production: Auth-Limits im Dashboard lesend geprüft; öffentliches Auth-Settings-Readback zeigt `mailer_autoconfirm=false` und `disable_signup=false`. Die Inventur ergab ein bestätigtes Auth-Konto, eine Owner-Mitgliedschaft und keine offenen Einladungen. Keine Adressen, Tokens oder CRM-Inhalte wurden in den Nachweis übernommen.
- Lokal: `tests/local-auth-lifecycle.mjs` prüft mit synthetischen Konten tatsächliche Refresh-Rotation, globale Abmeldung einer zweiten Sitzung, einmalige Recovery-Verwendung, Passwortwechsel, Ablehnung des alten Passworts und E-Mail-Bestätigung. Testkonten werden anschließend gelöscht.
- Lokal: `tests/local-auth-recovery-limits.ps1` startet kurzlebige GoTrue- und Postgres-Container aus vorhandenen Images ohne Image-Download. Der Recovery-Endpunkt weist abgelaufene Einmal-Tokens ab und liefert bei Überschreiten des Limits HTTP 429; ein zweiter Test-IP-Bucket bleibt unabhängig. Container und Testnetz werden im Cleanup entfernt. Es wird keine externe Mail versendet.
- Production: Die Migrationen `20261215051424` und `20261215054154` sind angewendet. Der Datenbankkatalog bestätigt die eingeschränkten Tabellenrechte und Richtlinien sowie die Sitzungs- und AAL2-Prüfung für Workspace-Owner und -Admins. Interne Tabellen ohne Client-Nutzung sind für Browserrollen gesperrt. `meetings` und `lead_scores` haben die für den jeweiligen Anwendungspfad nötigen mandantengebundenen Rechte.
- Lokal: Rollenmatrix, direkte RLS-Matrix über 20 mandantenfähige Tabellen, Leak-Check mit 34 Fremdmandanten-Fixtures, Legacy-Tabellen-Matrix und privilegierte Workspace-Matrix bestanden. Die Live-API-Matrix prüfte zusätzlich Meeting- und Lead-Score-Pfade sowie das Entfernen eines bereits angemeldeten Mitglieds samt Audit-Ereignis. Die entfernte Mitgliedschaft gewährt unmittelbar keinen Workspace-Zugriff mehr.
- Production wurde nicht mit einem Burst, echten Reset-Mails oder Änderungen am bestehenden Konto getestet. Die lokalen Datenbanktests verwenden synthetische Daten und rollen ihre Transaktionen zurück; API-Testkonten werden bereinigt.

## Einzelstatus

| Punkt | Nachweis | Rest / Entscheidung |
|---|---|---|
| 1.5 Login- und Reset-Limits | Production-Limits lesend geprüft; isolierter GoTrue-Test bestätigt HTTP 429 und getrennte IP-Buckets für Token und Recovery. | Abgeschlossen für die Auth-Drosselung. Die tatsächliche Mailzustellung und deren Kontingent sind vor Launch gesondert zu prüfen. |
| 1.6 Sitzungen und Rotation | Lokale Rotation und globale Abmeldung einer zweiten Sitzung bestanden. Ein isolierter GoTrue-/Mailpit-Lauf bestätigte die reguläre Rotation erneut. Im Production-Dashboard wurden 3.600 Sekunden Access-Token-Laufzeit, aktivierte Erkennung kompromittierter Refresh-Tokens und 10 Sekunden Wiederverwendungsfenster lesend bestätigt. | Teilweise. Das Verhalten außerhalb des Wiederverwendungsfensters wurde nicht praktisch geprüft. Die Production-Konfiguration wurde nicht verändert. |
| 1.7 Automatischer Timeout | Browser-Abmeldung nach 30 Minuten und serverseitige Inaktivitätsprüfung für geschützte Data-API- und Storage-Zugriffe ausgerollt. Sechs Funktionstests sowie die lokale Datenbankprobe mit Ablauf, abgewiesenem Zugriff und neuer Anmeldung bestanden. Production bestätigt Migration, RLS, Funktionsrechte und Healthcheck. | Teilweise. Der angemeldete Production-Ablauftest steht noch aus. Supabase Auth kann weiterhin ein Token erneuern. Das verlängert die serverseitige Frist nicht. |
| 1.8 Widerruf nach Passwortänderung | Reset und Einstellungen verwenden denselben Helfer und prüfen die globale Abmeldung. Lokale Auth-Probe mit zweiter Sitzung, Fehlerfalltests und isolierter Mailpit-Reset bestanden. Eine zusätzliche lokale Probe bestätigte die Entfernung beider Sitzungen aus `auth.sessions` und die Neuanmeldung. | Teilweise. Kontrollierter Production-Nachweis steht aus. Bereits ausgestellte JWTs können bis zum Ablauf gültig bleiben. Geschützte Workspace-Helfer prüfen zusätzlich die aktive Sitzung. Die Production-Optionen für kürzliche Anmeldung und aktuelles Passwort beim Ändern waren deaktiviert. |
| 1.9 E-Mail-Verifizierung | Production meldet mailer_autoconfirm=false; das Dashboard bestätigt die aktivierte E-Mail-Bestätigung. Lokaler Bestätigungsflow und Ablehnung unbestätigter Anmeldung bestanden. Ein isolierter GoTrue-/Mailpit-Lauf bestätigte den Empfang und die Nutzung des Bestätigungslinks. | Teilweise. Zustellung und Bestätigung mit einem kontrollierten Production-Postfach vor Launch nachweisen. |
| 1.10 Passwort-Reset | Lokaler Recovery-Flow mit einmaliger Verwendung und Passwortwechsel bestanden; isolierter GoTrue-Test weist abgelaufene Tokens ab. Ein weiterer Mailpit-Lauf bestätigte Empfang, Link und Anmeldung mit dem neuen Passwort. CAPTCHA, PKCE-Callback und globale Abmeldung sind im Anwendungspfad vorhanden. Das Production-Dashboard zeigt 600 Sekunden E-Mail-OTP-Ablaufzeit. | Teilweise. Kontrollierte Zustellung, Einmaligkeit und Ablauf im Production-Flow vor Launch abnehmen. Die lokale Testkonfiguration verwendet eigene Fristen. |
| 1.11 RBAC | Rollenmatrix und reale lokale API-Tests bestanden. Production-DB verlangt für Owner/Admin eine aktive AAL2-Sitzung; direkte Workspace-Erstellung ist gesperrt, die begrenzte Onboarding-RPC bleibt verfügbar. | Abgeschlossen für die vorhandenen Workspace-Rollen. Bei Rollen- und Richtlinienänderungen erneut prüfen. |
| 1.12 Minimale Rechte | Rollenobergrenzen, Funktionsrechte, privater Dateibucket, RLS und API-Zugriffe lokal geprüft. Das Erstsetup nutzt eine auf den eigenen ersten Workspace begrenzte Transaktion. Die Produktionsmigrationen sind angewendet. 434 lesende Prüfungen der Rechte und Konfiguration bestanden ohne Abweichung. Die [Berechtigungsmatrix](security-access-matrix.md) enthält die Inventur privilegierter Serverstellen. | Abgeschlossen im dokumentierten Umfang. Die Service Role bleibt für Auth-Verwaltung global privilegiert. Neue Objekte und Serveraktionen bei Änderungen erneut prüfen. Ein vollständiger angemeldeter Produktionsdurchlauf bleibt Teil der allgemeinen Release-Abnahme. |
| 1.13 Support und Administration | Die gewählte Betriebsregel schließt Support-Datenzugriff aus. Das Rollenmodell enthält keine Support-Rolle. Unbekannte Rollen erhalten keine Workspace-Rechte. Plattform-Administration benötigt eine bestätigte Allowlist-Identität und MFA. | Abgeschlossen im vorhandenen Rollenmodell und lokal getestet. Vor einer späteren Einführung von Support-Zugriff Umfang, Zustimmung, Befristung und Audit festlegen und testen. Support-Personal darf keine Kundenmitgliedschaften erhalten. |
| 1.14 Keine geteilten Admin-Konten | Production-Inventur am 2026-12-15 mit einem bestätigten Auth-Konto, verifiziertem MFA und einer Owner-Mitgliedschaft. Der Betreiber bestätigte am selben Tag, dass er sein Admin-Konto ausschließlich selbst nutzt und nur seine eigene Adresse in der Admin-Liste steht. | Abgeschlossen im aktuellen Kontenumfang auf Basis von Inventur und Betreiberbestätigung. Bei weiteren Admin-Konten erneut prüfen. |
| 1.15 Regelmäßige Prüfung | Wiederholbare, rein lesende Inventur in `scripts/access-review.sql` und lokalem Runner. Production am 2026-12-15 mit 1 Konto, 1 bestätigter E-Mail, 1 Konto mit verifiziertem MFA, 1 Owner-Mitgliedschaft und 0 offenen Einladungen. Der Betreiber bestätigte die alleinige eigene Zuordnung in der Plattform-Admin-Liste. | Erste Prüfung abgeschlossen. Vierteljährlich und bei Rollenänderungen wiederholen. Nächste Prüfung am 2027-03-15. |
| 1.16 Offboarding | MFA-geschützte Kontosperre mit Audit, Data-API-Vorabprüfung, RLS und privatem Dateibucket ausgerollt. Lokale HTTP-Tests prüfen Sperre, Wiederfreigabe und Audit. Alte Sitzungen bleiben nach Freigabe gesperrt. Google-Antworten wurden simuliert. | Teilweise. Kontrollierte Betriebsabnahme in Production steht aus. Bereits ausgestellte signierte Links, laufende Vorgänge und weitere externe Dienste benötigen eigene Behandlung. |

## Wiederholung lokal

Supabase und den lokalen Next.js-Server starten. `.env.local` muss auf lokale Supabase-URLs und lokale Schlüssel zeigen. Die folgenden Opt-ins gelten nur für die jeweilige PowerShell-Sitzung:

```powershell
$env:CLOSEFLOW_LOCAL_AUTH_LIFECYCLE = "1"
node tests/local-auth-lifecycle.mjs
$env:CLOSEFLOW_LOCAL_DB = "1"
npm run test:legacy-table-rls
npm run test:privileged-workspace-rls
npm run test:rls-matrix
npm run test:rls-leak
npm run test:local-permissions
./tests/local-auth-recovery-limits.ps1
```

Die Recovery-Probe benötigt Docker und die bereits vorhandenen Images `postgres:17` und GoTrue `v2.199.0`. Bei fehlenden Images wird kein Download ausgelöst. Die Testskripte enthalten zusätzliche Opt-ins für einzelne Datenbankprüfungen; deren Fehlermeldung nennt den benötigten Wert. Keine Production-Zugangsdaten für lokale Tests verwenden.

## Berechtigungsprüfung

Verantwortlich ist der Workspace-Owner, später eine benannte Sicherheitsadministration. Vierteljährlich und nach jeder Aufnahme, Rollenänderung oder Kündigung Auth-Konten, bestätigte E-Mails, Plattform-Admin-Allowlist, Workspace-Rollen, MFA/Passkeys, offene Einladungen und Betreiberzugänge prüfen. Nicht mehr benötigte Rechte entziehen und offene Einladungen entfernen. Datum, prüfende Rolle, aggregierte Zahlen, Entscheidung und nächsten Termin ohne Geheimnisse festhalten.

Die Inventur vom 2026-12-15 und die anschließende Betreiberbestätigung bilden die erste dokumentierte Prüfung. Die individuelle Nutzung und der Inhalt der Plattform-Admin-Liste wurden vom Betreiber bestätigt. Die Identität wurde dabei nicht unabhängig technisch verifiziert. Nächster Termin: 2027-03-15.

Die aggregierte Abfrage steht in `scripts/access-review.sql`. Sie kann mit einer autorisierten, lesenden Datenbanksitzung ausgeführt werden. Sie gibt keine E-Mail-Adressen aus. Für die lokale Wiederholung gilt

```powershell
$env:CLOSEFLOW_LOCAL_DB = "1"
npm run review:access:local
```

In Vercel unter **Project → Settings → Environment Variables** die Produktionszuordnung von `CLOSEFLOW_ADMIN_EMAILS` mit den benannten Personen abgleichen. Nur persönlich zugeordnete Konten mit MFA zulassen. Ein gesetzter Wert allein bestätigt die Zuordnung nicht. Prüfer, Datum, Ergebnis und nächsten Termin im internen Prüfprotokoll festhalten. Adressen und Geheimnisse gehören nicht in dieses Repository.

## Rollen und Support

`CLOSEFLOW_ADMIN_EMAILS` wird nur für bestätigte E-Mail-Identitäten ausgewertet. Es gibt keine Support-Allowlist und keine Support-Datenroute. Die Plattformrolle gewährt keine Workspace-Mitgliedschaft. Die bestehenden Admin-Routen verlangen zusätzlich AAL2.

Vor Einführung eines Support-Datenzugriffs müssen die erlaubten Felder und Aktionen, die Zustimmung des betroffenen Owners, eine Befristung sowie Protokollierung und Entzug festgelegt und mit getrennten Mandanten getestet werden.

## Offboarding

Die neue Anwendungssperre wird lokal über **Admin → Registered Users → Zugriff beim Ausscheiden sperren** ausgelöst. Die Aktion verlangt Plattform-Admin und MFA. Eigene Konten und andere Plattform-Admins können über diese Funktion nicht gesperrt werden. Einträge in der Plattform-Admin-Liste werden gesondert verwaltet.

1. Identität und Zuständigkeit prüfen. Betroffene Workspaces und Eigentümerübergaben klären. Bei dringendem Sperrbedarf die Anwendungssperre setzen und eine fehlende Owner-Übergabe anschließend gesondert behandeln.
2. Die Sperre verhindert geschützte Anwendungszugriffe über die geprüften APIs, RLS-Regeln und den privaten Dateibucket. Die Sperre und das Plattform-Audit werden in einer Datenbanktransaktion geschrieben.
3. Für dauerhaftes Ausscheiden zusätzlich Mitgliedschaften durch berechtigte Owner oder Admins entfernen. Externe Integrationen, geplante Aktionen, bestehende signierte Links und deren Ablaufzeiten gesondert prüfen. Die Anwendungssperre beendet keine bereits ausgegebenen externen Zugangsdaten.
4. Bei einer irrtümlichen Sperre kann ein Plattform-Admin mit MFA den Zugriff wieder freigeben. Alte Sitzungen bleiben gesperrt. Die betroffene Person benötigt eine neue Anmeldung.
5. Zeitpunkt, Verantwortlichen und Ergebnis dokumentieren. Bei unvollständigem Entzug den Vorgang eskalieren. Konten oder Kundendaten nicht als Ersatz für die Sperre löschen.

Die Umsetzung setzt zusätzlich eine Supabase-Auth-Sperre für 876000 Stunden. Eine bereits unabhängig gesetzte Sperre bleibt erhalten. Bei der Wiederfreigabe hebt CloseFlow nur eine noch übereinstimmende eigene Sperre auf. Bereits ausgestellte signierte Links und externe Sitzungen haben eigene Gültigkeitsregeln. Laufende Anfragen können vor der Sperre begonnen haben. Migrationen und Anwendungscode wurden am 15.12.2026 ausgerollt. Die kontrollierte Betriebsabnahme der Sperr- und Wiederfreigabeflows in Production steht aus.

## Lokale Abnahme der neuen Sperre

Die Migration `20261215152142_enforce_account_access_suspension.sql` wurde lokal angewandt. Die bestehenden öffentlichen RLS-Tabellen erhalten eine zusätzliche Sitzungsprüfung. Bei neuen Tabellen und Storage-Buckets muss diese Regel bei der Migration erneut berücksichtigt werden. Der Server verlangt die Datenbankmigration vor dem Anwendungscode.

Die lokalen Tests prüfen die Rollengrenzen, definierte Funktionsrechte, die privaten Zugriffstabellen und den privaten Bucket. Der HTTP-Test prüft MFA, abgewiesene unberechtigte Aktionen, Sperre einer bestehenden Sitzung, Datei- und Datenzugriff, Wiederfreigabe, neue Anmeldung und Audit. Die Testkonten und die Testdatei werden bereinigt. Die lokale Mandantenprüfung mit synthetischen Fremddaten bestand für 36/36 Tabellen mit vorbereiteten Testzeilen.

Die Migration `20261215162754_enforce_account_access_for_data_api.sql` ergänzt die PostgREST-Vorabprüfung für angemeldete Konten. Sie setzt die projektweite Einstellung `pgrst.db_pre_request` und bricht bei einem bereits abweichenden Datenbank-Hook ab. Storage wird durch eigene Richtlinien geprüft. Realtime und andere Dienste benötigen gegebenenfalls eigene Kontrollen. Die Migration `20261215163159_protect_suspended_account_integrations.sql` schützt das Speichern von Integrationen und verhindert die Wiederfreigabe bei verbliebenen Verbindungen. Bestätigte Trennungen erhalten einen Audit-Eintrag. Der lokale HTTP-Test simuliert eine offene Integration und deren Bestätigung. Echte Google-Tokens wurden nicht verwendet.

Bei fehlgeschlagenem Widerruf bleibt das Konto gesperrt. In der Administration kann die Trennung erneut versucht werden. Für nicht unterstützte Anbieter ist eine gesonderte bestätigte Trennung erforderlich. Falls der Anbieter den Widerruf bestätigt hat und die lokale Verbuchung fehlschlägt, muss der Betreiber den Anbieterstatus prüfen und die Verbuchung nach dokumentierter Bestätigung nachholen. Keine Zugangsdaten in Tickets oder Protokolle übernehmen.

Vor Production zuerst die betroffenen Einstellungen und vorhandenen Hooks prüfen, eine wiederherstellbare Sicherung erstellen und die Migrationen in der angegebenen Reihenfolge anwenden. Anschließend den passenden Anwendungscode ausrollen und die kontrollierten Sperr- und Wiederfreigabeprüfungen mit einem freigegebenen Testkonto wiederholen. Einen Rollback und die Behandlung bestehender signierter Links sowie externer Sitzungen vorab festlegen.

`20261215165820_scope_workspace_onboarding.sql` begrenzt das Erstsetup auf einen neu angelegten eigenen Workspace. `20261215170153_track_account_auth_suspension.sql` speichert und protokolliert die Auth-Sperrschritte. Die lokale HTTP-Abnahme prüft eine echte lokale Auth-Sperre, eine unabhängige Sperre und die anschließende Wiederfreigabe.

Bei einem unterbrochenen Auth-Aufruf bleibt der Zustand `applying` oder `clearing` offen. Der Zugriff in CloseFlow bleibt gesperrt. Der Betreiber prüft den tatsächlichen Auth-Status und den Audit-Verlauf, bevor er mit der geschützten Funktion `record_account_auth_ban_state` den Zustand abgleicht. Eine unklare vorhandene Sperre wird als `external` behandelt und muss separat geklärt werden. Zugangsdaten gehören nicht ins Protokoll.

Nach einem unklaren `applying` kann der Betreiber die Sperre als `external` erfassen. Ist beim Anbieter keine Sperre aktiv, kann er anschließend über `pending` erneut sperren lassen. Bei `clearing` wird nur bei bestätigter Aufhebung `cleared` erfasst. Eine weiterhin aktive oder nicht zuordenbare Sperre bleibt zur gesonderten Klärung `external`. Die Zustandsänderung verlangt die bisherige Zustandskennung und wird mit dem handelnden Konto protokolliert.

Für die Produktionsabnahme gehören die Migrationen `20261215152142`, `20261215162754`, `20261215163159`, `20261215165820` und `20261215170153` in diese Reihenfolge. Vorher sind der bisherige Data-API-Hook, eine wiederherstellbare Sicherung und der Rückfallweg zu prüfen. Bei einem Anwendungs-Rollback müssen Sperrprüfungen und bestehende Auth-Sperren erhalten bleiben. Eine Rückkehr zu einer Version ohne diese Prüfungen erfordert eine Wartungssperre bis zur Wiederherstellung des Schutzes.

## Begrenzung direkter Serverrechte vom 15.12.2026

Die lokal angewandten Migrationen `20261215172002` und `20261215172143` entziehen der Service Role direkte Tabellenrechte auf `user_integrations`, `account_access_suspensions` und `platform_access_events`. Der Anwendungscode verwendet dafür sechs geschützte Funktionen. Der lokale Test bestätigt die Tabellen- und Funktionsrechte. Der HTTP-Test bestätigt Sperre, Integrationsbereinigung, Wiederfreigabe und Audit mit synthetischen Konten. Der Produktionsbuild ist bestanden.

Die Migrationen benötigen den zugehörigen Anwendungscode. Vor einem Produktionsrollout die bisherigen Migrationen und Sicherung prüfen, ein Wartungsfenster einplanen und die beiden Migrationen nach den vorherigen anwenden. Anschließend den passenden Code ausrollen und die freigegebenen Funktionstests wiederholen. Für einen Rollback auf älteren Code wären die früheren Tabellenrechte gezielt wiederherzustellen. Die bisherigen Sperrkontrollen müssen dabei erhalten bleiben. Production wurde für diese Änderungen noch nicht abgenommen.

Die Begrenzung dieser drei Tabellen war ein Zwischenschritt. Die anschließende Migration begrenzt die weiteren direkten Backend-Tabellenrechte. Die Service Role bleibt für die Supabase-Auth-Verwaltung privilegiert.

## Backend-Rechte und Produktionsrollout

Die Migration `20261215174143` begrenzt lokal die direkten Tabellenrechte der Service Role auf die in der [Berechtigungsmatrix](security-access-matrix.md) aufgeführten Operationen. Der Server verwendet zweckgebundene Clients. Die Auth-Verwaltung benötigt weiterhin die privilegierte Supabase-Identität. Die Anwendung begrenzt deren Verwendung je Aufgabe. Die lokalen Rechte-, Funktions- und HTTP-Tests prüfen die angegebenen Grenzen.

Feedback-Links verwenden künftig `FEEDBACK_SIGNING_SECRET` mit mindestens 32 zufälligen Zeichen. Vor dem Rollout muss ein eigener Wert in der Produktionsumgebung hinterlegt werden. Mit dem Wechsel werden bisher mit der Service Role signierte Feedback-Links ungültig. Betroffene Links müssen neu erstellt werden.

Vor der Produktionsmigration den Berechtigungsstand und eine wiederherstellbare Sicherung erfassen. Externe Betriebs- und Testskripte mit direktem Service-Role-Zugriff können durch die neuen Rechte ausfallen und benötigen einen gesondert autorisierten Betriebszugang. Für einen Rückfall die zuvor gesicherten Tabellenrechte gezielt wiederherstellen und die passende Anwendungsversion verwenden.

## Produktionsstand vom 15.12.2026

- Das verschlüsselte Backup `backup-20261215-212453` bestand die Prüfsummenprüfung einschließlich der zwei Storage-Dateien. Der tatsächliche Restore dieses konkreten Backups wurde nicht durchgeführt.
- Die Migrationen `20261215152142`, `20261215162754`, `20261215163159`, `20261215165820`, `20261215170153`, `20261215172002`, `20261215172143`, `20261215174143` und `20261215211700` sind im Produktionsledger eingetragen. Die letzte Migration entzieht der Service Role auch die Rechte auf fünf ältere Tabellen, die in der ursprünglichen Liste fehlten.
- Vercel-Deployment `e55f5db` ist Produktion. `GET /api/health` lieferte HTTP 200 mit `database=ok` und `config=ok`. Die öffentliche Startseite lieferte weiterhin HTTP 503 mit der Wartungsseite.
- `scripts/verify-backend-grants.sql` lieferte in Production 434 Prüfungen ohne Abweichung. Dazu gehören die Tabellen- und Funktionsrechte, die privaten Zugriffstabellen, die Spaltenrechte, der Data-API-Hook und der private Dateibucket. Die lokale Prüfung `tests/local-access-grants.mjs` und die lokalen HTTP-Workflows für Feedback, Cron und Abrechnung bestanden ebenfalls.
- Die Produktion wurde über Healthcheck und lesende SQL-Abfragen geprüft. Ein angemeldeter Durchlauf der privilegierten Oberfläche wurde bei diesem Rollout nicht beobachtet. Die Browsersteuerung konnte die offizielle Domain aufgrund ihrer URL-Richtlinie nicht öffnen. Der vollständige angemeldete Durchlauf bleibt für die allgemeine Release-Abnahme vorgesehen.
- Am 15.12.2026 wurden die lokalen Rechte-, Onboarding- und angemeldeten Kontosperrtests erneut bestanden. Die Tests der Serverzwecke und Feedback-Signaturen bestanden ebenfalls. Damit ist 1.12 für die dokumentierten Berechtigungen abgeschlossen. Die frühere Anforderung einer vollständigen Produktions-Oberflächenabnahme für diesen einzelnen Punkt wurde als zu weit gefasst eingeordnet.
- Alte Feedback-Links sind durch den Wechsel des Signaturgeheimnisses ungültig. Neue Links werden beim angemeldeten Abruf erzeugt und müssen bei Bedarf neu weitergegeben werden. Es wurden keine Links versendet.

## Quellen

- [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase sessions](https://supabase.com/docs/guides/auth/sessions)
- [Supabase sign out](https://supabase.com/docs/guides/auth/signout)
- [Supabase Auth testing](https://supabase.com/docs/guides/auth/testing-auth-flows)
- [Supabase password security](https://supabase.com/docs/guides/auth/password-security)
- [Supabase User Management](https://supabase.com/docs/guides/auth/managing-user-data)

## Sitzungsfrist und lokale Mail-Abnahme vom 15.12.2026

Die Migration `20261215223417` ist lokal und in Production angewandt. Sie prüft die letzte gemeldete Aktivität anhand der Datenbankzeit und verhindert die Wiederbelebung abgelaufener Sitzungen. Der Browser meldet Interaktionen höchstens einmal pro Minute. Ohne Meldungen läuft der Zugriff spätestens 30 Minuten nach der letzten serverseitig gespeicherten Aktivität ab. Bei Verbindungsfehlern kann die Frist früher enden. Die Schutzwirkung gilt für die durch die bestehende Sitzungsprüfung erfasste Data API und Storage. Andere Dienste benötigen eigene Kontrollen.

Der lokale Test `npm run test:session-timeout` bestand mit sechs Tests. `npm run test:local-session-idle` prüfte mit einem synthetischen Konto die aktive Sitzung, den simulierten Ablauf, die Ablehnung geschützter Daten und eine neue Anmeldung. `npm run test:local-auth-mail-lifecycle` prüfte mit kurzlebigen lokalen Docker-Containern Bestätigungs- und Reset-Mail, Rotation, globale Abmeldung und Anmeldung mit neuem Passwort. Es wurden keine externen E-Mails versendet und keine Images heruntergeladen. Die Opt-ins heißen `CLOSEFLOW_LOCAL_IDLE_TEST=1` und `CLOSEFLOW_LOCAL_AUTH_MAIL_TEST=1`. Für den ersten Test ist zusätzlich lokale Supabase-Konfiguration erforderlich. Typecheck und Next.js-Produktionsbuild bestanden.

Der Production-Rollout am 15.12.2026 verwendete Vercel-Commit `ef098c7` und die Migration `20261215223417`. Vor der Migration wurden keine laufenden Auth-Sitzungen und keine gesperrten Konten gezählt. Der öffentliche Healthcheck meldete für diesen Commit Datenbank und Konfiguration als in Ordnung. Die Datenbank bestätigte aktiviertes RLS, fehlenden direkten Client-Lesezugriff auf die Aktivitätstabelle und Ausführungsrecht der Meldefunktion nur für angemeldete Clients. Die lokale Ablaufprobe wurde danach erneut bestanden. Der Browserzugriff auf die offizielle Domain war durch die Browser-Richtlinie blockiert. Ein angemeldeter Production-Ablauftest steht aus.

Die Migration gibt vorhandenen Sitzungen 30 Minuten Übergangszeit. Geöffnete alte Clients müssen innerhalb dieser Zeit neu geladen werden, damit sie Aktivität melden. Bei Rücknahme zuerst die frühere Sitzungsprüfung aus `20261215152142` per neuer Migration wiederherstellen und danach den Anwendungscode zurücknehmen. Die neue Aktivitätstabelle kann ungenutzt verbleiben. Der letzte geprüfte Production-Dump entstand vor den späteren Migrationen. Für diesen additiven Rollout wurde kein neuer Voll-Dump erstellt. Der vorherige Funktionsstand und das vorherige Vercel-Deployment bleiben als Rückfallweg verfügbar.

Nach dem Rollout lieferte `scripts/verify-backend-grants.sql` in Production 442 lesende Prüfungen ohne Abweichung. Die lokale Ablaufprobe und alle sechs Sitzungstests bestanden erneut nach dem Abgleich des Migrationsledgers.

## Zusätzliche Passwort- und Sitzungsprobe

Mit `CLOSEFLOW_LOCAL_PASSWORD_REVOCATION_TEST=1` und `npm run test:local-password-session-revocation` lässt sich die lokale Probe wiederholen. Sie erstellt ein markiertes synthetisches Konto, meldet zwei lokale Sitzungen an und führt den CloseFlow-Passwortwechsel samt globaler Abmeldung aus. Danach prüft sie die entfernten Sitzungszeilen und eine neue Anmeldung. Das Testkonto wird anhand der Markierung gelöscht und die Bereinigung bestätigt. Der Test akzeptiert nur den lokalen Supabase-Endpunkt auf Port 54321 und verbindet sich mit der lokalen Datenbank auf Port 54322. Er sendet keine E-Mail und verwendet keine widerrufenen Tokens erneut.

Bei der erneuten Production-Inventur am 15.12.2026 waren keine Auth-Sitzungen oder Aktivitätsmeldungen vorhanden. Der angemeldete Produktionsablauf für 1.7 und die kontrollierten Abnahmen für 1.8 bis 1.10 und 1.16 bleiben offen. Die Inventur verändert keine Konten.

## Erneute lokale Prüfung der gelben Punkte

- 1.7 berücksichtigt zusätzlich Zeigerbewegungen und Scrollen als Aktivität. Die Ereignisbehandlung wird beim Verlassen der Komponente entfernt. Die Prüfung der serverseitigen Meldung wird bei häufigen Ereignissen höchstens einmal pro Sekunde angestoßen, erfolgreiche Meldungen bleiben auf höchstens eine pro Minute begrenzt. Die lokale Ereignisprüfung und die Tests der Zeitgrenzen sind bestanden.
- Die lokalen Integrationsprüfungen bestätigen für 1.16, dass eine fehlgeschlagene oder nicht unterstützte Trennung offen bleibt und erst nach Bestätigung verbucht wird. Sie verwenden simulierte Anbieterantworten.
- Der isolierte GoTrue-/Mailpit-Test für 1.6, 1.8, 1.9 und 1.10 wurde erneut bestanden. Er prüft Bestätigung, reguläre Rotation, globale Abmeldung, Reset-Zustellung und Anmeldung mit neuem Passwort. Es wurden keine externen E-Mails versendet oder Images heruntergeladen.
- Die lesende Produktionsinventur ergab weiterhin keine Auth-Sitzungen oder Aktivitätsmeldungen. Ohne kontrolliertes Produktions-Testkonto und kontrolliertes Postfach lassen sich die angemeldeten Abnahmen nicht belegen. Die gelben Punkte bleiben offen. Die Prüfung des Verhaltens bei wiederverwendeten Refresh-Tokens außerhalb des Fensters bleibt einer gesonderten fachlich autorisierten Prüfung vorbehalten.

Die Änderung zur Aktivitätserkennung wurde als Vercel-Produktionsdeployment `dpl_Dj3pcewkQebpc8X7FTkKDjNYUunF` aus Commit `c51fda3` mit Status `READY` ausgerollt. Der öffentliche Healthcheck meldete für diesen Commit `database=ok` und `config=ok`. Die unmittelbar anschließende Abfrage der Fehler- und Fatal-Logs für dieses Deployment ergab im verfügbaren 15-Minuten-Fenster keine Treffer. Für das Projekt waren keine Vercel-Drains konfiguriert. Diese kurze Beobachtung ersetzt keine längerfristige Überwachung oder angemeldete Abnahme.

## Beobachtung der Produktionsfrist am 16.12.2026

Nach der vom Betreiber durchgeführten Anmeldung ergab die rein lesende, aggregierte Abfrage um 05:57 UTC eine Auth-Sitzung mit aktueller Aktivitätsmeldung. Die letzte gespeicherte Aktivität lag bei 05:56:29 UTC. Um 06:28 UTC ergab dieselbe Abfrage weiterhin eine Sitzung, keine Meldung innerhalb von 30 Minuten und eine Meldung außerhalb der Frist. Die letzte Aktivität war unverändert. Damit ist der Ablauf der gespeicherten Frist beobachtet. Die Abfrage ordnet die Sitzung keiner Person zu und belegt weder die Browser-Weiterleitung noch die Ablehnung eines konkreten geschützten Produktionsaufrufs. Diese Abnahme bleibt offen.

Die Wartungsfreigabe läuft ebenfalls nach 30 Minuten ab. Ohne Freigabe liefert die öffentliche Login-Seite HTTP 503 mit der Wartungsseite. Der Betreiber meldete nach der Wartezeit eine Fehleransicht. Die genaue Browsermeldung wurde nicht erfasst. Der Ablauf der Wartungsfreigabe kann die Beobachtung überlagern. Die Browser-Abnahme muss daher nach erneuter regulärer Wartungsfreigabe zwischen Login und weiter bestehender Sitzung unterscheiden. Die Wartungsdauer wird für die Prüfung nicht verändert.
