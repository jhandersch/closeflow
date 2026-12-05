# Incident-Plan (Sicherheits- und Betriebsvorfälle)

Kurzer Ablauf für den Betreiber. Ziel: Schaden begrenzen, Ursache finden, Nutzer informieren, daraus lernen.

## 1. Erkennen

- `npm run monitor:snapshot -- 1` (Health, Fehler, Datenbank, Test-Nutzer).
- Vercel Logs und Supabase Logs, Fehler unter Settings → Monitoring in der App.
- Hinweise von Nutzern oder externen Meldern (Kontakt im Impressum).

## 2. Einstufung

Im Zweifel zunächst die höhere plausible Stufe wählen und nach gesicherter Evidenz herabstufen. Schweregrad beschreibt die Reaktion, nicht die spätere rechtliche Meldeentscheidung.

| Stufe | Beispiel | Reaktion |
|---|---|---|
| P0 – kritisch | bestätigter oder plausibler Cross-Tenant-Zugriff, aktiver Service-/Signing-Key-Leak, unautorisierter privilegierter Zugriff, destruktiver Datenangriff oder erheblicher Ausfall | sofort Incident-Commander aufrufen; betroffene Zugänge/Integrationen isolieren, Belege sichern und Auswirkungen/Datenschutz bewerten; Updates bis Eindämmung eng takten |
| P1 – hoch | verdächtiger Zugriff auf sensible Daten ohne bestätigten Umfang, kompromittiertes Nutzer-/Providerkonto mit begrenzter Reichweite, anhaltender Sicherheitsfehler oder Integritätsabweichung | unverzüglich triagieren und am selben Tag eskalieren; Scope, Zugriffe und Kunden-/Providermaßnahmen bestimmen |
| P2 – begrenzt | Einzelne nicht-sensitive Funktion, blockierter Angriff ohne Zugriffshinweis, begrenzte Fehlerspitze | am selben Werktag erfassen, prüfen und mit Termin nachverfolgen |

Bewertung und Eskalation dokumentieren mindestens: Vertraulichkeit/Integrität/Verfügbarkeit, betroffene Systeme/Tenants, Datenklassen und ungefähre Zahl, privilegierte Identitäten/Secrets, Zeitraum, Erkennbarkeit, fortbestehender Zugriff, mögliche Kunden-/Betroffenenfolgen sowie Datenschutz-/Vertragsmeldepflichten. Fehlende Fakten als unbekannt kennzeichnen, nicht als „keine Auswirkung“.

## 3. Sofortmaßnahmen

1. **Commander einsetzen und Zeitpunkt notieren.** Wenn die benannte Person nicht erreichbar ist, übernimmt der Betreiber bis zur Übergabe; Vertretungs-/Kundenkontakte bleiben Go-live-Voraussetzung.
2. **Eindämmung passend wählen:** betroffene App-Funktionen/Writes, Nutzer-/Admin-Sitzungen, OAuth-Verbindungen, API-Schlüssel, Providerzugänge oder Deployments gezielt sperren/widerrufen. `MAINTENANCE_MODE` blockiert laut Runbook nicht Health, Cron und Stripe-Webhook; daher für jeden Vorfall prüfen, welche Pfade weiterlaufen und sie separat deaktivieren, falls sie betroffen sind. Deployment-Rollback behebt keine Datenbank- oder Secret-Kompromittierung.
3. **Secrets nach Abschnitt 5 rotieren** und Abhängigkeiten überwachen. Den alten Schlüssel erst widerrufen, wenn Abhängigkeiten kontrolliert auf die neue Version zeigen, außer aktive Ausnutzung verlangt sofortigen Widerruf.
4. **Beweise vor Änderungen sichern:** Providerlogs sind kurzlebig; UTC-Zeitfenster zeitnah exportieren. Originale schützen, SHA-256 berechnen und Transfers/Personen protokollieren (Abschnitt 8). Keine Rohdaten/Secrets in gewöhnliche Tickets kopieren.
5. **Vor Datenreparaturen sichern:** aktuelle Backup-/Restore-Schutzbedingungen aus `docs/backup-restore.md` und `docs/disaster-recovery.md` einhalten. Bei aktiver Zerstörung zunächst Schaden stoppen und forensisch nötigen Zustand sichern; ungeprüfte Wiederherstellung nicht über Beweismittel schreiben.

## 4. Beheben und Wiederherstellen

- Fehlerhaften Deploy zurückrollen (Vercel → Deployments → Promote vorherigen Stand).
- Datenverlust: Restore nach `docs/backup-restore.md` (in-place oder neues Projekt).
- Nach dem Fix: `npm run verify:release`, relevante Tests (`test:cross-tenant:suite`, `test:automations-e2e`) und `monitor:snapshot`.
- Wartungsmodus erst nach grünen Prüfungen abschalten.

## 5. Secrets rotieren (Reihenfolge)

| Secret | Wo | Danach |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY`, JWT-Secret | Supabase → Settings → API | Vercel-Variable ersetzen, Redeploy |
| `CRON_SECRET` | Vercel (Wert mit `openssl rand -hex 32` erzeugen) | Redeploy, Cron einmal manuell testen |
| `RESEND_API_KEY` | Resend → API Keys | Vercel-Variable ersetzen, Redeploy |
| Stripe-Keys und Webhook-Secret | Stripe Dashboard | Vercel-Variablen ersetzen, Webhook testen |
| Azure-OpenAI-Key | Azure Portal → Keys (Key 2 verwenden, Key 1 neu erzeugen) | Vercel-Variable ersetzen |
| Google-OAuth-Secret | Google Cloud Console | Vercel-Variable ersetzen |

Alte Schlüssel immer widerrufen, nicht nur ersetzen. Secrets nie in Chat, Tickets oder Commits einfügen.

## 6. Meldung

- Personenbezogene Daten betroffen: Rolle (Verantwortlicher/Auftragsverarbeiter), erster Kenntniszeitpunkt, betroffene Systeme/Daten und mögliches Risiko unverzüglich dokumentieren. Als Auftragsverarbeiter den zuständigen Kunden-Verantwortlichen **ohne unangemessene Verzögerung** informieren.
- Handelt CloseFlow für die betroffene Verarbeitung als Verantwortlicher, die Aufsichtsbehörde **ohne unangemessene Verzögerung und, soweit machbar, binnen 72 Stunden** nach Kenntnis informieren, sofern die Verletzung voraussichtlich zu einem Risiko für Rechte und Freiheiten natürlicher Personen führt. Bei voraussichtlich fehlendem Risiko ist keine Behördenmeldung erforderlich; die Verletzung und die begründete Entscheidung dennoch dokumentieren. Eine verspätete Meldung muss die Verzögerung erläutern.
- Betroffene Personen bei voraussichtlich hohem Risiko **ohne unangemessene Verzögerung** benachrichtigen; gesetzliche Ausnahmen vor Anwendung fachlich prüfen und begründen. Datenschutzverletzungen, Risikobewertung, Meldung/Nichtmeldung und Maßnahmen nachvollziehbar protokollieren.
- Kontaktdaten, Vertretung, Zuständigkeit und Kommunikationsfreigabe nach Firmengründung in [`privacy-operations-draft.md`](./privacy-operations-draft.md) und diesem Plan ergänzen; den Ablauf vor Go-live üben.
- Kurzen Vorfallbericht anlegen: Zeitpunkt, Ursache, betroffene Daten, Maßnahmen, Lehren.

## 7. Kommunikation

Vor externem Versand Rolle, Fakten, Empfänger, Rechts-/Vertragsfrist und Freigabe prüfen. Nur bestätigte Tatsachen nennen; unbekannte Punkte, nächste Aktualisierung und sichere Rückkanäle klar ausweisen. Keine unbestätigte Ursache, Schuldzuweisung, Geheimnisse oder Daten anderer Kunden teilen.

**Erste Statusmeldung an einen betroffenen Workspace-Kunden (Entwurf):**

> Wir untersuchen einen Sicherheitsvorfall, der Ihren Workspace möglicherweise betrifft. Derzeit bestätigte Fakten: [nur bestätigte Fakten oder „noch in Prüfung“]. Betroffene Systeme und Zeitraum: [Stand/Unsicherheit]. Bereits ergriffene Maßnahmen: [Maßnahmen]. Wir aktualisieren Sie bis [Zeit UTC] über [vereinbarter sicherer Kanal]. Bitte melden Sie Rückfragen an [bestätigter Sicherheitskontakt].

**Benachrichtigung betroffener Personen, falls nach Prüfung erforderlich (Entwurf, fachlich/rechtlich freizugeben):**

> Es gab eine Datenschutzverletzung, die [Datenkategorien und Zeitraum, soweit bestätigt] betreffen kann. Mögliche Folgen: [konkrete und verständliche Bewertung]. Wir haben [Maßnahmen] ergriffen und empfehlen Ihnen [konkrete Schutzmaßnahme, falls zutreffend]. Kontakt: [bestätigter Datenschutzkontakt]. Diese Mitteilung wird bei neuen bestätigten Erkenntnissen aktualisiert.

Platzhalter müssen vor Versand ersetzt und geprüft werden; Mustertexte sind keine bestätigte Meldung oder Rechtsfreigabe.

## 8. Nachbereitung

- Ursache dauerhaft beheben, Test ergänzen, der das Problem künftig fängt.
- Diesen Plan bei Bedarf anpassen.

## 9. Triage- und Beweisdokumentation

Für jeden Vorfall eine eindeutige Incident-ID vergeben und nur in einem zugriffsbeschränkten Ablageort dokumentieren. Zeiten als UTC mit Quelle/Unsicherheit festhalten; nicht rückwirkend schätzen. Tatsachen, Hypothesen und Entscheidungen getrennt kennzeichnen.

| Feld | Eintrag |
|---|---|
| Incident-ID / Meldeweg / Eingang UTC | Ausfüllen |
| Commander / Stellvertretung / Protokollführer | Ausfüllen; Rolle und Erreichbarkeit verifizieren |
| Schwere / Begründung / nächste Neubewertung | Ausfüllen; unknowns und herabgestufte Evidenz dokumentieren |
| Betroffene Systeme, Tenants, Datenklassen und Zeitraum | Nur bestätigte/geschätzte Werte kennzeichnen; keine unnötigen Datenkopien |
| Erkennungszeit und verwendete Zeitquelle | UTC, Quelle, bekannte Drift/Unsicherheit |
| Eindämmung / Auswirkung auf verbleibende Cron-, Webhook-, Auth- und Adminpfade | Zeitpunkt, handelnde Person, beobachtete Wirkung und Restrisiko |
| Datenschutz-/Vertrags-/Kundeneinstufung und Entscheider | Entscheidung, Fristen, Grund, Benachrichtigung oder begründete Nichtmeldung |
| Nächste Aktion / Owner / Termin | Eindeutige Aktion, zuständige Person und Zeitpunkt |

Beweismittel separat inventarisieren: Beweis-ID, Quelle/Provider, Konto/Projekt, UTC-Abfragezeitraum, Exportzeit und exportierende Person, Originaldateiname/-größe, SHA-256, Speicherort/ACL, jede Übergabe (von/an/UTC/Zweck), Analyse-Kopie und Aufbewahrungs-/Löschentscheidung. Originale schreibgeschützt aufbewahren; Hashes schützen nicht vor gemeinsamem Austausch von Datei und Manifest. Erforderliche Providerexporte, Audit-Logs, Deployment-/Konfigurationsstände und betroffene Commit-/Request-IDs früh sichern. Rechtliche Aufbewahrung/Beweissicherung durch zuständige Fachperson abstimmen; keine unnötigen vollständigen Kundendatensätze sammeln.

## 10. Tabletop-Übung

Mindestens vor Go-live eine moderierte Übung nach [`incident-exercise-template.md`](./incident-exercise-template.md), danach jährlich und nach wesentlichen Änderungen/Vorfällen durchführen. Übungsdaten klar als synthetisch markieren; keine produktiven Secrets rotieren und keine echte Kundennachricht auslösen. Ergebnisse, Entscheidungszeiten, Lücken, Owner und Fälligkeiten dokumentieren. Eine Vorlage allein gilt nicht als Übung.

## Kontakte und Zugänge (vom Betreiber zu pflegen)

- 2FA aktiv bei: GitHub, Vercel, Supabase, Azure, Resend, Stripe, Google Cloud.
- Notfallzugang (Recovery-Codes) offline gesichert.
