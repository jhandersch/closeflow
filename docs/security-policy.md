# Security-Policy (CloseFlow)

Stand: 2026-12. Gilt für den Betreiber (Einzelperson, Firmengründung geplant). Offene Punkte sind als **OFFEN** markiert.

## 1. Zugriff und Berechtigungen
- Produktionszugänge: GitHub, Vercel, Supabase, Resend, Stripe, Google Cloud, Azure. Nur der Betreiber hat Zugang.
- Pflicht: Zwei-Faktor-Authentifizierung auf allen genannten Konten (Status pro Konto: Betreiber pflegt in `go-live-checklist.md`).
- Anwendungsrollen: owner, admin, member. Mandantentrennung über RLS und Workspace-Prüfungen (`npm run lint:tenancy`).
- Berechtigungs-Review: vierteljährlich. Prüfen: Workspace-Mitglieder mit Rolle admin/owner, offene Einladungen, GitHub-Kollaborateure, Vercel-/Supabase-Mitglieder.
- Offboarding: Zugang bei Vercel, Supabase, GitHub und Google sofort entziehen, danach Secrets rotieren (siehe `incident-plan.md`, Abschnitt 5).

## 2. Secrets
- Secrets liegen nur in Vercel-Umgebungsvariablen bzw. lokal in `.env.local` (nicht im Repo). GitHub Secret-Scanning und Push-Protection sind aktiv.
- Rotation: sofort bei Verdacht oder Offboarding, sonst jährlich. `CRON_SECRET` mindestens 32 Zeichen.
- Keine Secrets in Logs, Audit-Payloads (werden in `src/lib/auditLog.ts` gefiltert) oder Chats. Resend-Fehler werden nur als feste Eventkategorie protokolliert; rohe Providerfehler dürfen weder in Logs noch API-Antworten gelangen. Weitere Server-/Client-Fehlerpfade und Providerlogs werden noch auditiert.

## 3. Logging und Aufbewahrung
- Audit-Trail (Tabelle `audit_logs`): Workspace-/Owner-Erstellung, Rollenänderungen, Einladungen, Mitgliedsentfernungen, Exporte, Automationen, Integrationen und Planwechsel. Sichtbar für owner/admin unter Einstellungen → Monitoring; Schreiben der Audit-Einträge ist best-effort, externe Vollständigkeitsalarme fehlen.
- Fehler-Events: Alarm per E-Mail bei Fehlerspitze (Cron `alerts`, täglich).
- Anmeldeereignisse: erfolgreicher Primärlogin wird mit interner Nutzer-ID in der service-only Tabelle `security_events` protokolliert; Passwort-/MFA-Fehler bleiben in den Supabase-Auth-Logs (Aufbewahrung durch Anbieter, Tarif-abhängig).
- Abmeldeereignisse: `auth.logout.requested` wird vor lokalem oder globalem Sign-out ohne IP, E-Mail, Token oder User-Agent angehängt. Die Erfassung ist best-effort und bestätigt nicht, dass der Provider-Sign-out abgeschlossen wurde.
- Platform-Admin-Lesezugriffe auf Nutzerliste und Übersicht werden nach AAL2 in `security_events` protokolliert; wenn das Audit-Schreiben fehlschlägt, wird die Antwort mit Nutzerdaten nicht ausgeliefert.
- Audit-Logs werden 12 Monate aufbewahrt. Die produktive Datenbankfunktion für eine täglich geplante, auf 20.000 Datensätze pro Lauf begrenzte Löschung ist eingerichtet; der Vercel-Cron wird mit dem Code-Deployment aktiviert. Betriebsprüfung und Alarmkontrolle nach dem ersten Lauf bleiben erforderlich.
- Providerlogs sind nicht zentral korreliert. Der Vercel-Log-Drain bleibt deaktiviert, bis Zielsystem, Datenverarbeitungsvertrag, Datenfelder/PII-Filter, Zugriff und Retention freigegeben sind; die aktuelle Hobby-Runtime-Log-Aufbewahrung ist kurz. Leere zeitlich begrenzte Abfragen gelten nicht als Verfügbarkeits- oder Vollständigkeitsnachweis.

## 4. Änderungen
- Das aktive `main`-Ruleset verbietet Löschen/non-fast-forward und verlangt `CI / verify` sowie `CodeQL/analyze`. Es erzwingt derzeit keine Pull-Request-/Review-Pflicht und erlaubt einem Repository-Role-Actor den Bypass-Modus `always`; 06.04/06.16 bleiben bis zur Behebung **OFFEN**.
- CI (`.github/workflows/ci.yml`) prüft Typen, Tenancy, Tests, `npm audit`, Lizenzen und SBOM. Dependabot prüft npm und GitHub Actions wöchentlich; Snyk-Check läuft am PR.
- Der Betreiber prüft jede Dependabot-Aktualisierung innerhalb von 7 Tagen: Änderungsumfang/Release Notes, Lizenz und direkte/transitive Auswirkungen sichten; CI, `npm audit`, Snyk und betroffene Security-Tests abwarten. Keine automatische Übernahme von Major-Updates.
- Kritische/hohe Schwachstellen in Produktionsabhängigkeiten werden innerhalb von 7 Tagen behoben. Major-Updates benötigen vorab Kompatibilitätsprüfung und anschließend Release-Gates. Nicht sofort behebbarer Befund erhält dokumentierte Risiko-/Mitigationsentscheidung, Verantwortlichen und Ablaufdatum im Risk Register; keine undatierten Dauer-Ausnahmen.
- Monatlich offene Dependabot-/Snyk-Befunde, Ausnahmen und EOL-/abgekündigte Pakete sichten; vierteljährlich Paketbestand und ungenutzte direkte Abhängigkeiten überprüfen. Gemergte Update-PRs müssen auf CI- und Provider-Status geprüft werden.
- Migrationen und Produktionsdeploys nur mit bewusster Freigabe des Betreibers.

## 5. Vorfälle
Siehe `incident-plan.md`. Datenschutzvorfälle: Meldung an Aufsichtsbehörde binnen 72 h (**OFFEN:** Kontakt und Verantwortliche nach Firmengründung eintragen).

## 6. Datenklassifizierung
| Klasse | Beispiele | Schutz |
|---|---|---|
| Streng vertraulich | Passwort-Hashes, API-Keys, OAuth-Tokens, Service-Role-Key | nur Server, nie im Client, nie in Logs |
| Vertraulich | Leads, Kunden, Notizen, Rechnungsdaten, E-Mail-Inhalte | RLS, TLS, Export nur owner/admin und auditiert |
| Intern | Audit-Logs, Monitoring-Daten, Nutzungszähler | Zugriff nur owner/admin |
| Öffentlich | Landing Page, Feedback-Seite | keine personenbezogenen Daten |
