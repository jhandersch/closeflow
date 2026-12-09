# Aufgaben nach der Firmengründung

Alles, was bewusst auf später verschoben ist. Solange diese Punkte offen sind, bleibt die Release-Matrix NO-GO und der Wartungsmodus aktiv. Reihenfolge = empfohlene Priorität.

## 1. Rechtliches (Blocker für Go-Live)
- [ ] Firma gründen, Rechtsform und Verantwortliche festlegen
- [ ] Impressum, Datenschutzerklärung, AGB mit finalen Firmendaten
- [ ] Auftragsverarbeitungsverträge (AVV) mit Supabase, Vercel, Resend, Stripe, Google, Microsoft/Azure; Drittlandtransfers prüfen
- [ ] Verarbeitungsverzeichnis nach Art. 30 und TOM je tatsächlicher Verarbeitung vervollständigen und fachlich/rechtlich freigeben; [`privacy-operations-draft.md`](./privacy-operations-draft.md) und `security-architecture-inventory.md` sind Arbeitsgrundlagen, keine Freigabe.
- [ ] Rechtsgrundlage, Zweck, Rollen und Speicherfristen je Verarbeitung festlegen; Löschkonzept inkl. Providerkopien, Storage und Backupablauf freigeben. Für `audit_logs` sind 12 Monate technisch vorbereitet.
- [ ] DSFA-Screening je Verarbeitung durchführen und dokumentieren; bei Erforderlichkeit DSFA und gegebenenfalls vorherige Konsultation vor Verarbeitung abschließen. DSB-Anwendbarkeit prüfen.
- [ ] Datenschutzkontakt, Incident-Verantwortliche/Vertretung und Kundenkontaktweg festlegen; den risikobasierten Meldeablauf in `incident-plan.md` üben.
- [ ] Synthetisches Incident-Response-Tabletop nach `incident-exercise-template.md` durchführen; Zeitlinie, Entscheidungszeiten, Findings, Owner und Retests erfassen.
- [ ] AVV, Subprocessor und Drittlandtransfer je tatsächlich genutztem Anbieter und Zweck prüfen, abschließen und Nachweise ablegen.
- [ ] Datenschutzerklärung mit echten Betreiberangaben, tatsächlichen Empfängern/Transfers, Rechtsgrundlagen und Fristen fachlich/rechtlich prüfen. Musterwerte in `src/app/datenschutz/page.tsx` bleiben Go-live-Blocker.
- [ ] Verfahren für Betroffenenanfragen inkl. sicherem Tracker, Fristenkontrolle, vollständiger Datenquellensuche, Antwortvorlage und dokumentierter Zuständigkeit freigeben und testen.
- [ ] Cookie-/Tracking-Prüfung der Landing Page

## 2. Konten auf die Firma umstellen
- [ ] Firmen-E-Mail-Adressen (Betreiber, Support, Sicherheit, Datenschutz)
- [ ] GitHub, Vercel, Supabase, Resend, Stripe, Google Cloud, Azure auf Organisations-Konten bzw. Firmenadresse; 2FA prüfen
- [ ] Mindestens eine zweite Vertrauensperson mit Notfallzugang (Single Point of Failure)
- [ ] `CLOSEFLOW_ALERT_EMAIL` auf Firmenadresse; `EMAIL_FROM` mit verifizierter Resend-Domain
- [ ] Alle Secrets nach dem Umzug rotieren

## 3. Zahlungen
- [ ] Stripe-Konto verifizieren, Live-Schlüssel und Live-Webhook einrichten
- [ ] Steuerliche Einstellungen (USt, Rechnungsdaten)
- [ ] Zahlungs-Testlauf mit echter Karte, Rückerstattung testen

## 4. Google-Integration
- [ ] OAuth-Verifizierung (Datenschutzerklärung, Domain, Scope-Begründung)
- [ ] Bei sensiblen Scopes (Gmail) ggf. externes Sicherheits-Assessment (CASA)

## 5. Betrieb und Sicherheit
- [ ] Supabase Pro für tägliche DB-Backups (7 Tage Aufbewahrung); PITR ist ein separates Add-on und kostet laut aktueller Supabase-Dokumentation ca. 100 USD/Monat für 7 Tage. Tarif/PITR bewusst budgetieren und nach Firmenkonto im Dashboard belegen; danach vollständige DB/Auth/Storage-Restoreübung mit RPO/RTO-Messung
- [ ] Vercel-Tarif prüfen (Cron-Limits, Logs, Team-Funktionen)
- [ ] Wartungsmodus kurz abschalten und auf Vercel testen: Header, Cron `alerts`, E-Mail-Versand; danach DAST (ZAP) gegen Preview
- [ ] CSP beim Go-live: zuerst `CSP_REPORT_ONLY=1` in Vercel setzen, eingeloggte Seiten durchklicken (Konsole auf Verstöße prüfen), danach Variable entfernen (= erzwingen)
- [ ] KI vor Go-live: Azure-Region/Aufbewahrung/AVV dokumentieren; Prompt-Injection-Red-Team mit synthetischen CRM-Notizen und importierten Texten durchführen; offene Kontrollen aus `docs/ai-security-review.md` abarbeiten
- [ ] Externer Penetrationstest, Nachtests der Befunde
- [ ] Rollback-Übung auf Vercel, DR-Übung mindestens vierteljährlich
- [ ] Audit-Log-Retention-Cron nach Deployment überwachen; erster Lauf und Alarmzustellung bestätigen
- [x] GitHub Actions auf Commit-SHAs pinnen (2026-11-21; Contract-Test in CI)
- [ ] Passkey-Unterstützung bei Supabase klären
- [ ] Uptime-Monitoring mit Benachrichtigung (Handy) einrichten
- [x] Übersetzung der neuen UI-Texte (Audit log) ins Deutsche (2026-11-21; Eventnamen und bekannte Payload-Felder/-Werte lokalisiert)

## 6. Organisation
- [ ] Rollen, Owner, Stellvertretung und Freigabegrenzen gemäß `security-governance-runbook.md` schriftlich benennen
- [ ] Vierteljährliche Berechtigungs-/Risiko-/Providerreviews gemäß `access-review-procedure.md` terminieren und ersten vollständigen Review protokollieren; jährliche Policy-/Awareness-Reviews ebenfalls terminieren
- [ ] Mitarbeiter-Onboarding/Offboarding, Vertraulichkeitsvereinbarung und Schulung vor Daten-/Kontozugriff verbindlich machen und Nachweise führen; Offboarding nach [`offboarding-procedure.md`](./offboarding-procedure.md) einschließlich Provider-Sitzungswiderruf und erster Drill
- [ ] Zeitlich begrenzten Ausnahmeprozess mit unabhängiger Genehmigung und Ablaufkontrolle freigeben
- [ ] Optional: Zertifizierung (ISO 27001, SOC 2) erst bei Kundenbedarf

## 7. Go-Live
- [ ] Release-Matrix vollständig abarbeiten (Final Approval Block ausfüllen)
- [ ] Wartungsmodus abschalten, Smoke-Test auf Produktion
- [ ] Erste Wochen: tägliche Kontrolle von Alarm-Mail, Monitoring und Audit-Log
