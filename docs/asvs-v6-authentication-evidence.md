# OWASP ASVS 5.0.0 V6 – Authentication

Stand: 2026-12-10. Prüfbasis ist Kapitel V6 des fest angehefteten OWASP-ASVS-Releases `v5.0.0_release`. Alle 35 Anforderungen mit Mindestlevel 1 oder 2 sind einzeln bewertet. Originaltexte stehen im offiziellen [ASVS-Release](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json); dieses Dokument erfasst nur IDs und Prüfergebnisse.

## Production- und Codebefund

Die Supabase-Production-Auth-Seite wurde read-only geprüft. E-Mail/Passwort und Magic-Link/E-Mail-OTP sind aktiv; Signup ist aktiviert und E-Mail-Bestätigung verlangt. Google und Azure sind als OAuth-Provider aktiv. Phone, SAML, manuelles Identity Linking und anonyme Anmeldung sind aus. Email OTP umfasst 8 Ziffern. Die Ablaufzeit wurde auf 600 Sekunden reduziert (vorher 3.600); nach dem Speichern waren die Änderungen im Dashboard nicht mehr ausstehend. Die Production-Mindestlänge wurde auf 8 gesetzt; Supabase maskiert diesen Zahlenwert in der Dashboard-A11y-Ausgabe, weshalb ein unabhängiger Rücklesewert und ein echter Auth-API-Negativtest noch fehlen. Zusammensetzungszwänge sind nicht gewählt. `Prevent use of leaked passwords` ist aus; Supabase zeigt die Funktion als Pro-only, das Projekt läuft im Free-Tarif.

Die lokale Supabase-Konfiguration setzt nun ebenfalls Mindestlänge 8, keine erzwungene Zeichenzusammensetzung und 600 Sekunden E-Mail-OTP-Laufzeit. Die Weboberfläche erzwingt mindestens 8 Zeichen bei Signup, Reset und Passwortänderung. Beim Passwortwechsel sendet CloseFlow aktuelles und neues Passwort; Reset nach verifiziertem Recovery-Link ist getrennt und verlangt bei vorhandenem TOTP-Faktor MFA. Passwörter werden nicht getrimmt, gekürzt oder kleingeschrieben. Die App hat kein Vokabular für projektspezifisch verbotene Passwörter und keine lokale Top-3000-/Breached-Password-Prüfung.

Privilegierte Rollen werden über Supabase-TOTP/AAL2 geschützt, doch normale Mitglieder müssen MFA nicht einschreiben. Daher bleibt V6.3.3 **Open**. Die Production-Katalogabfrage gab 0 MFA-Recovery-Code-Datensätze zurück. Der Recovery-Code-Generator wurde von 40 auf 128 Zufallsbits erhöht; die normalisierten Codes werden per SHA-256 nur als Hash gespeichert, einmalig atomar verbraucht und Recovery-Code-Endpunkte sind benutzerbezogen rate-limitiert. Dies verhindert die kostengünstige Offline-Suche des früheren 40-Bit-Codesatzes, ersetzt aber keine Passwort-Leak-Prüfung.

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|---|
| V6.1.1 | 01.04; 01.05 | Partial | Dokumentierte Supabase-Rate-Limits, hCaptcha-Frontend und hCaptcha-Contracts schützen Passwort, Registrierung, Reset und Magic-Link-Request. Die serverseitige CAPTCHA-Prüfung, adaptive Antwort und belastbare Negativ-/Lasttests gegen Credential-Stuffing fehlen. |
| V6.1.2 | 01.04 | Open | Es gibt keine dokumentierte Liste projektspezifischer Passwortbegriffe (CloseFlow-/Organisationsname, Domains, Rollen, interne Bezeichnungen) und keine nachgewiesene Blockierung. |
| V6.1.3 | 01.01; 01.09; 01.10 | Partial | Pfade: Passwort, E-Mail-Magic-Link/OTP, Google-/Azure-OAuth, Signup, E-Mail-Verifikation, Recovery-Link, TOTP und Recovery-Code. Auth-Callback, AuthGuard und MFA-Setup decken zentrale Übergänge ab; ein vollständiges Kontroll-/Assurance-Mapping samt Negativtest für jeden Pfad fehlt. |
| V6.2.1 | 01.03; 01.08 | Partial | UI, lokale Supabase-Konfiguration und Production-Einstellung auf mindestens 8 Zeichen gesetzt. Die Dashboard-Rücklese zeigt den Zahlenwert maskiert; tatsächlicher Provider-Negativtest für 7 Zeichen ist offen. |
| V6.2.2 | 01.08 | Partial | Kontoeinstellungen bieten Passwortwechsel und beenden nach Erfolg alle Sessions. Ein Provider-/Browser-Integrationstest aller Fehler- und Erfolgspfade fehlt. |
| V6.2.3 | 01.08 | Partial | Die Einstellungsroute verlangt aktuelles und neues Passwort und übermittelt `current_password`. Die Supabase-Einstellung „Require current password when updating“ ist aus; Provider-Enforcement und Live-Negativprobe mit falschem aktuellem Passwort fehlen. Der Reset-Pfad bleibt davon getrennt. |
| V6.2.4 | 01.04 | Open | Keine Prüfung gegen eine Top-3000-Liste schwacher Passwörter vorhanden. |
| V6.2.5 | 01.03 | Partial | `password_requirements` ist lokal leer und im Production-Dashboard ist keine Zeichenmischungsregel ausgewählt. UI/API-Negativmatrix für reine Buchstaben, Ziffern, Symbole und Unicode fehlt. |
| V6.2.6 | 01.03 | Partial | Login-, Reset- und Einstellungsfelder verwenden `type=password`; Screenshot-/Browser-Abnahme für alle Auth-Seiten und Passwortmanager ist offen. |
| V6.2.7 | 01.03 | Partial | Es gibt keinen `onPaste`-/Autofill-Block; `autocomplete` unterstützt `current-password`/`new-password`. Browser- und Screenreader-Abnahme fehlen. |
| V6.2.8 | 01.03 | Partial | Die Auth-Methoden erhalten den Passwortwert unverändert; nur E-Mail wird normalisiert. Kein Live-Auth-Test auf Groß-/Kleinschreibung, Rand-Whitespace und lange Werte. |
| V6.2.9 | 01.03 | Partial | Kein CloseFlow-`maxLength`-Attribut beschränkt den Passwortwert; 64+ Zeichen wurden aber nicht gegen die aktuelle Supabase-Production-API getestet. |
| V6.2.10 | 01.03 | Partial | CloseFlow erzwingt keine periodische Rotation. Der vollständige Provider-/Betriebsnachweis zu Passwortgültigkeit und kompromittierten Konten fehlt. |
| V6.2.11 | 01.04 | Open | Wie V6.1.2: keine dokumentierte projektspezifische Begriffsliste und kein Provider-/App-Block dagegen. |
| V6.2.12 | 01.04 | Open | Production-Schalter für bekannte/leaked Passwörter ist aus und Supabase kennzeichnet ihn als Pro-only. Es gibt keinen alternativen serverseitigen Check. Bis zu einer tragfähigen Umsetzung ist dies ein Release-Restpunkt. |
| V6.3.1 | 01.04; 01.05 | Partial | Auth-Rate-Limits und hCaptcha sind vorhanden; die Rate-Limit-Werte stehen in [`security-control-register.md`](./security-control-register.md). Keine gezielte Live-Drossel-/CAPTCHA-Umgehungsprüfung; keine missbräuchliche Sperrung ausgelöst. |
| V6.3.2 | 01.01; 01.14 | Partial | Im Produktcode wurde kein Default-Admin-/Root-Benutzer oder festes Standardpasswort gefunden. Production-Abfrage zählt einen Auth-Benutzer, ohne Identität/Anmeldedaten zu lesen; vollständige Provider-/Seed-Inventur fehlt. |
| V6.3.3 | 01.01 | Open | MFA ist aktuell für privilegierte Rollen vorgesehen, nicht verpflichtend für alle App-Nutzer. CAPTCHA ist kein zweiter Authentisierungsfaktor. Die Einführung eines allgemeinen MFA-Gates erfordert einen sicheren Owner-Enrollment-/Recovery-Rollout und darf nicht vor dessen Live-Abnahme erzwungen werden. |
| V6.3.4 | 01.01; 01.09; 01.10 | Partial | Password-, Magic-Link-, Google- und Azure-Wege sind im Produktcode ersichtlich; privilegierte AAL2-Gates existieren. Nicht privilegierte Nutzer, direkte Callback-/OTP-Varianten und jede Providerkonfiguration sind nicht vollständig auf gleich starke Regeln geprüft. |
| V6.4.1 | 01.09; 01.10 | Partial | CloseFlow verlangt beim Signup selbst gesetzte Passwörter und stellt keine temporären Passwörter aus. Bestätigungs-/Einladungslinks werden providerseitig erstellt; ihr gesamter Lebenszyklus und eine abschließende Live-Ablaufprobe fehlen. |
| V6.4.2 | 01.03 | N/A | Es gibt keine Passwort-Hinweise und keine Wissensfragen/„secret questions“ in UI oder Auth-Flow. Bei Einführung neu bewerten. |
| V6.4.3 | 01.10 | Partial | Recovery-Callback verlangt bei bereits eingeschriebenem MFA-Faktor AAL2, bevor ein neues Passwort gesetzt wird. Recovery-Code ersetzt keinen Faktor für unmittelbaren Datenzugriff, sondern widerruft Faktoren/Sessions und erzwingt Neuanmeldung; Provider-/Browser-Abnahme bleibt offen. |
| V6.4.4 | 01.01; 01.10 | Partial | Recovery verlangt Primär-Login plus einen vorher ausgegebenen hochentropischen Einmalcode, löscht die Faktoren serverseitig, widerruft Sessions und zwingt neue TOTP-Einschreibung. Identitätsnachweis-/Faktorverlusttest mit realem Production-Provider fehlt. |
| V6.5.1 | 01.01 | Partial | Recovery-Code-Verbrauch erfolgt atomar und einmalig; Tests decken Replay ab. TOTP-/E-Mail-OTP-Replay innerhalb eines Zeitfensters ist für den echten Provider noch nicht kontrolliert getestet. |
| V6.5.2 | 01.01 | Partial | Recovery-Codes haben 128 CSPRNG-Bits und liegen als SHA-256-Hash vor; bei mindestens 112 Bit ist ein Standard-Hash zulässig. Production hatte 0 gespeicherte Recovery-Codes vor dem Rollout. TOTP-Seeds verwaltet Supabase Auth; Provider-/Schema-Nachweis für alle Faktoren bleibt offen. |
| V6.5.3 | 01.01 | Partial | Recovery-Code-Generator nutzt Node `crypto.randomBytes(16)`; TOTP-Seed-/Challenge-Erzeugung liegt bei Supabase Auth. Vollständiger Providerbeleg für alle Authentisierungsgeheimnisse und Runtime-Tests fehlen. |
| V6.5.4 | 01.01 | Partial | Recovery-Codes bieten 128 Bit; Production-E-Mail-OTP ist 8-stellig und TOTP verwendet den Supabase-Authenticator. Verifikation der tatsächlichen Faktorparameter und eines TOTP-Codes live bleibt offen. |
| V6.5.5 | 01.01; 01.10 | Partial | Production-E-Mail-OTP/Magic-Link 600 s; lokale Konfiguration ebenfalls 600 s. Supabase-TOTP ist zeitbasiert; Recovery-Codes sind Einmalcodes ohne separate Ablaufzeit. Providerablauf und Expiry-/Replay-Negativproben fehlen. |
| V6.6.1 | 01.01 | N/A | Supabase Production Phone-Anmeldung und Phone-MFA sind deaktiviert; CloseFlow bietet keine PSTN-/SMS-MFA. Bei Aktivierung neu bewerten. |
| V6.6.2 | 01.09; 01.10 | Partial | E-Mail-Magic-Links/OTP sind providerseitig einmalig und jetzt auf 600 s begrenzt. Bindung, Request-Wechsel, Cross-Account und Wiederverwendung wurden nicht durch live OTP-Negativtests belegt. |
| V6.6.3 | 01.04; 01.05 | Partial | Supabase begrenzt Auth-Verifikation auf 30 Anfragen/5 Minuten; hCaptcha schützt relevante UI-Aktionen. Provider-Fehler-/Rate-Limit-Verhalten gegen Code-Brute-Force wurde nicht kontrolliert ausgelöst. |
| V6.8.1 | 01.01; 01.13 | Partial | Google und Azure sind aktiv; Supabase verwaltet Auth-Identitäten pro Provider, manuelle Verknüpfung ist aus. Kein Negativtest für gleiche E-Mail/Provider-ID über beide IdPs und kein vollständiger Identity-Linking-Audit. |
| V6.8.2 | 01.01 | Partial | OAuth läuft über Supabase Auth und den Code-Callback; Signaturprüfung der IdP-Assertions delegiert die Anwendung an Supabase. Tampered/ungültige Assertion- und Callback-Tests bzw. Providerbeleg fehlen. |
| V6.8.3 | 01.13 | N/A | SAML 2.0 ist in Production deaktiviert und es gibt keinen SAML-Assertion-Verarbeitungspfad im CloseFlow-Code. Bei SAML-/SSO-Einführung neu bewerten. |
| V6.8.4 | 01.01; 01.13 | Partial | Für privilegierte Aktionen prüft CloseFlow Supabase-AAL2, das aus einem lokal verifizierten Faktor stammt; ein IdP-`acr`/`amr`-Wert wird nicht als höhere Assurance vertraut. Der dokumentierte Fallback muss für alle Rollen/Pfade ausformuliert und live getestet werden. |

## Tests und Production-Restpunkte

Am 2026-12-10 bestanden 17/17 gezielte Contracts für Password-Policy, unveränderte Passwortübergabe, MFA-Recovery/Replay, aktive AAL2-Sitzung, privilegierte Rollen, hCaptcha-Auth-Flows und Inaktivitätstimeout. TypeScript, gezieltes ESLint und `git diff --check` bestanden. Es handelt sich nicht um vollständige Browser-/Provider-E2E-Tests.

Read-only Production-Abgleich bestätigte vor der Änderung 0 Recovery-Code-Datensätze. Nach der Änderung ist E-Mail-OTP-Ablauf 600 s gespeichert; die Mindestlänge wurde im Dashboard auf 8 gesetzt, aber deren Wert wird in der Oberfläche maskiert. Keine Anmeldung, kein CAPTCHA und kein Passworttest wurden ausgelöst. Vercel-Preview-/lokale Serverpfade, serverseitige CAPTCHA-Prüfung, global verpflichtende MFA, breached-/common-password-Blocklisten und IdP-Integrität/-Linking bleiben live/konzeptionell offen.

## Release-Restpunkte

1. Verlässliche Top-3000- und projektspezifische Passwort-Blockliste serverseitig durchsetzen; Schwach-/Kontext-/Leak-Negativtests hinzufügen. Für Breached Password Protection Tarif-/Eigenimplementierungsentscheidung treffen.
2. Mindestlänge 8 auf Production-Auth-API read-back/Negativtest bestätigen und 64+-Zeichen-/Unicode-/Whitespace-Regressionsmatrix live prüfen.
3. E-Mail-OTP-Ablauf 600 s, Einmalverwendung, Replay, falscher Nutzer, CAPTCHA-Serverprüfung und Provider-Rate-Limit auf isoliertem Auth-/Mailpit-Stack testen.
4. Sichere MFA-Verpflichtung für alle Nutzer samt Owner-Pilot, Recovery, Rollen-/IdP-Pfaden und AAL1-Negativmatrix vorbereiten. Bis zur sicheren Migration ist V6.3.3 **Open**.
5. Google/Azure-Identity-Kollision, ungültige Assertion/Callback, Rückkehr-URL, OAuth-MFA-Assurance und IdP-Fallback dokumentieren und testen.
