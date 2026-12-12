# OWASP ASVS 5.0.0 V10 – OAuth und OIDC

Stand: 2026-12-10. Prüfbasis ist das angeheftete OWASP-Release `v5.0.0_release`; alle 29 Anforderungen mit Mindestlevel 1 oder 2 sind einzeln bewertet. Originaltexte: [offizielle maschinenlesbare Prüfliste](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json). Status **Partial** bedeutet, dass es konkrete Implementierung oder Managed-Service-Kontrollen gibt, aber noch mindestens ein unabhängiger Negativ-/Live-Nachweis fehlt. **N/A** gilt nur für die hier festgelegte Produktgrenze.

## Produktgrenze und Flüsse

CloseFlow ist OIDC-Relying-Party für Anmeldung über Google und Azure. Der Browser startet `supabase.auth.signInWithOAuth()`; Supabase Auth vermittelt zum konfigurierten Anbieter, verwaltet PKCE und verarbeitet den Provider-Callback. CloseFlow tauscht im `/auth/callback` den Code mit `exchangeCodeForSession()` aus. Eine zweite, getrennte OAuth-Client-Integration verbindet pro angemeldetem CloseFlow-Nutzer Google Gmail/Calendar. Sie fordert nur `openid`, `email`, `gmail.send` und `calendar.events`, benutzt Authorization Code, `state`, serverseitigen Code-Tausch und verschlüsselte Refresh-Token-Speicherung. Google API-Zugriffe erhalten den Access Token nur im serverseitigen `Authorization`-Header. Der Google-Callback verlangt einen authentifizierten CloseFlow-Nutzer, begrenzt Eingaben, prüft HMAC-signierten nutzergebundenen State und rate-limitiert Start/Callback.

Read-only Production-Provider-Readback am 2026-12-10: Google und Azure sind aktiviert; manuelles Identity-Linking und anonyme Anmeldung sind aus. Google `Skip nonce checks` und `Allow users without an email` sind aus. Azure ist auf eine einzelne Tenant-URL konfiguriert; auch dort ist `Allow users without an email` aus. Beide Anbieter zeigen den Supabase Auth Callback als Redirect-URI. Der separate Supabase OAuth Server, der Drittanbieter-Clients mit CloseFlow-Identitäten versorgen würde, ist im Dashboard deaktiviert; die Oberfläche meldet die OAuth-Server-Funktion damit als nicht eingeschaltet. Client-Secrets wurden nicht eingeblendet oder kopiert. Diese UI-Konfiguration unterstützt die Scope-/Issuer-/Scope-Grenze, ersetzt aber keine Provider-Metadaten- und Browser-Laufzeittests.

CloseFlow stellt keine OAuth-Autorisierungs- oder OpenID-Provider-Schnittstelle für Drittanbieter-Clients bereit und hat weder Drittanbieter-Clientregistrierung noch OAuth-Grant-/Consent-Verwaltung. Die Anforderungen V10.4, V10.6 und V10.7 betreffen diese nicht vorhandene Provider-Rolle; sie sind für die CloseFlow-Produktgrenze N/A. OAuth-Provider-Verhalten von Supabase, Google und Microsoft bleibt als Managed-Service-/Abhängigkeitsnachweis offen und wird nicht als eigene Implementierung von CloseFlow ausgegeben.

## Einzelbewertungen

| ASVS-ID | Ergebnis | Befund, Beleg und Restnachweis |
|---|---|---|
| V10.1.1 | Partial | Google OAuth-Refresh-Token wird AES-256-GCM-verschlüsselt in der serverseitigen Integration gespeichert; Access Token wird nur im Server-zu-Google-API-Aufruf verwendet. Vollständige Browser-/Logs-/Fehler-/Telemetry-Prüfung aller Auth-Tokens und Produktions-Speicherpfade fehlt. |
| V10.1.2 | Partial | Google-State wird CSPRNG-basiert erzeugt, HMAC-SHA-256-signiert, an `user.id` gebunden und 10 Minuten akzeptiert; die Entropie wurde auf 128 Bit erhöht. Callback erfordert dieselbe angemeldete Nutzeridentität. Eine explizite browserseitige Transaktionsbindung/Einmalverbrauch und providerseitige PKCE-/Nonce-Negativtests sind nicht eigenständig live belegt. |
| V10.2.1 | Partial | Google-Callback prüft State vor dem Tokenaustausch. Supabase dokumentiert PKCE-Codeverifier-Cookie und Code-Tausch für SSR. Negative Browsertests gegen fremden/fehlenden/abgelaufenen State und Callback-Code fehlen. |
| V10.2.2 | Partial | Supabase vermittelt Google- und Azure-Anmeldung. Der app-eigene Google-API-Callback hat einen fest konfigurierten Token-Endpunkt und Google-Redirect; Mix-up-/Issuer-Prüfung für die beiden Supabase-Provider wird vom Managed Auth Service gehandhabt und ist nicht durch einen CloseFlow-Live-Negativtest belegt. |
| V10.3.1 | Partial | API-Routen validieren Nutzerzugriffe über Supabase `auth.getUser()`; Google-API-Ressourcen erhalten ausschließlich Googles Access Token. Vollständige falsche-Audience-Matrix für Supabase Auth/PostgREST und Google-Scopes/Audiences fehlt. |
| V10.3.2 | Partial | CloseFlow prüft Nutzer und Workspace-/Rollenrechte serverseitig; für Google fragt der Code nur Gmail-Senden und Kalendertermine an und kontrolliert zurückgegebene Scopes. Ein durchgängiger Test jeder delegierten Berechtigungsentscheidung und widerrufener/zu breiter Grants fehlt. |
| V10.3.3 | Partial | CloseFlow verwendet die von Supabase bestätigte stabile Nutzer-ID (`user.id`), nicht eine E-Mail-Adresse, als OAuth-State- und Integrationsbesitzerbindung. Die vollständige Issuer-/Subject-Identitätsmatrix aller Provider einschließlich Account-Linking ist nicht live abgenommen. |
| V10.3.4 | Partial | Sensible Routen haben MFA-/AAL-Gates; die Google-Integration verlangt angemeldete Nutzer. Provider-Claims für `acr`, `amr`, Authentifizierungsstärke und Aktualität werden nicht als einheitliche OAuth-Resource-Server-Policy über alle Routen geprüft. |
| V10.4.1 | N/A | CloseFlow betreibt keinen OAuth Authorization Server. Supabase-Auth-Redirect-Allowlist wird als Anbieter-/Projektkonfiguration separat nachgewiesen; keine Drittanbieter-Clientregistrierung in CloseFlow. |
| V10.4.2 | N/A | Keine eigene Authorization-Code-Ausgabe oder Token-Endpunkt in CloseFlow. |
| V10.4.3 | N/A | Keine eigene OAuth Authorization-Code-Ausgabe in CloseFlow. |
| V10.4.4 | N/A | CloseFlow stellt Drittanbieter-Clients keine Grants aus. |
| V10.4.5 | N/A | CloseFlow verwaltet keine OAuth-Authorization-Server-Refresh-Tokens für Drittanbieter-Clients. |
| V10.4.6 | N/A | CloseFlow ist kein OAuth Authorization Server; als OAuth-Client verwendet die Supabase-Integration den dokumentierten PKCE-Flow. |
| V10.4.7 | N/A | CloseFlow bietet keine dynamische OAuth-Clientregistrierung. |
| V10.4.8 | N/A | CloseFlow stellt keine OAuth-Authorization-Server-Refresh-Tokens aus. |
| V10.4.9 | N/A | CloseFlow besitzt keine Drittanbieter-Grants aus einer eigenen Authorization-Server-Rolle. Google-Integration kann der Nutzer in den App-Einstellungen trennen und die App widerruft Googles gespeicherten Refresh Token. |
| V10.4.10 | N/A | CloseFlow hat keinen eigenen Authorization Server mit Backchannel-Client-Authentisierung. Der Google-Code-Tausch authentisiert den vertraulichen Client mit Client Secret. |
| V10.4.11 | N/A | Keine Authorization-Server-Clientregistrierung durch CloseFlow. Als OAuth-Client fordert die Google-Integration die oben benannten minimalen Gmail-/Kalender-Scopes an. |
| V10.5.1 | Partial | Supabase Auth übernimmt den Provider-Login samt PKCE. Production Google `Skip nonce checks` ist aus; Google-Integrationscode verwendet keinen ID-Token-Claim mehr. Ein tatsächlicher Nonce-/ID-Token-Replay-Negativtest für Google und Azure fehlt. |
| V10.5.2 | Partial | Anwendungsnutzer wird durch Supabase-`user.id` identifiziert; manuelles Identity-Linking ist in Production deaktiviert. Für die Google-Integration stammt die angezeigte E-Mail nun aus `openidconnect.googleapis.com/v1/userinfo`, autorisiert mit dem frisch bezogenen Access Token, und wird nur bei `email_verified === true` übernommen. Provider-Sub- und Mehranbieter-Negativtests fehlen. |
| V10.5.3 | Partial | Google-API-Endpunkte und Token-Endpunkt sind auf feste HTTPS-Hosts verdrahtet; Production Azure ist an eine einzelne Tenant-URL gebunden und Supabase verwaltet Provider-Metadaten. Exakte Issuer-Allowlist-/Mix-up-Ablehnung der verwalteten Login-Provider ist nicht live negativ nachgewiesen. |
| V10.5.4 | Partial | Der vorherige Code dekodierte `id_token` ohne Signatur-/Audienceprüfung, obwohl die E-Mail nur Metadatum war. Dieser unsichere Payload-Pfad wurde entfernt; verifizierte UserInfo ersetzt ihn. CloseFlow verarbeitet externe ID Tokens nicht als Identitätsnachweis selbst. Vollständige Supabase-Provider-Audience-Negativtests stehen aus. |
| V10.5.5 | N/A | CloseFlow implementiert keinen OIDC Back-Channel-Logout-Token-Endpunkt. Logout erfolgt über Supabase Auth SDK und lokale Session-Cookies. |
| V10.6.1 | N/A | CloseFlow fungiert nicht als OpenID Provider und nimmt keine OIDC Authorization Requests für Drittanbieter an. |
| V10.6.2 | N/A | CloseFlow ist kein OpenID Provider und verarbeitet keine RP-initiierten Provider-Logout-Requests. |
| V10.7.1 | N/A | Keine OAuth-Authorization-Server-Consent-Entscheidung durch CloseFlow. Google/Microsoft zeigen die Consent-Oberfläche ihrer jeweiligen Provider. |
| V10.7.2 | N/A | Keine Consent-Oberfläche als Authorization Server in CloseFlow. Die angefragten Google-Scopes sind explizit und im Google-Provider sichtbar. |
| V10.7.3 | N/A | Keine Drittanbieter-Grantverwaltung durch CloseFlow. Nutzer können die Google-Integration in CloseFlow trennen; providerweite Grants sind bei Google zu widerrufen. |

## Änderungen und Tests

`signOAuthState()` erzeugt jetzt 128 statt 64 Zufallsbits pro Transaktion. Der Google-Code-Tausch nutzt den OAuth-Access-Token für den festen HTTPS-UserInfo-Endpunkt; der E-Mail-Wert wird nur bei erfolgreicher Antwort und `email_verified: true` übernommen. Ein Mock-Test belegt HTTPS-Ziel, Bearer-Header, verifizierte E-Mail und Ablehnung einer nicht verifizierten Adresse. Ein absichtlich nicht verifiziertes `id_token` im Token-Response wird nicht ausgewertet.

`node --experimental-strip-types tests/integrations.test.mjs`: **8/8 bestanden**. `node --experimental-strip-types --test tests/integrations.test.mjs` konnte hier nicht starten, weil der Test-Runner-Prozess mit Windows `spawn EPERM` scheiterte; der direkte Testdatei-Lauf führte dieselben Tests erfolgreich aus. Der bestehende OAuth-Input-Contract deckt Größenlimits ab, aber weder Browser-/Provider-Flows noch Live-Consent oder Widerruf. Keine echten Google-/Microsoft-Konten wurden angemeldet oder verändert.

## Release-Restpunkte

1. Supabase SSR OAuth-/PKCE-Flow lokal auf gesundem isoliertem Supabase-Stack mit synthetischen Konten durchspielen: falscher/fehlender/abgelaufener Codeverifier, State, Callback-Code, Provider-Abbruch und Login-CSRF müssen abgelehnt werden.
2. Isolierte Google-Test-App: Code-Replay, falscher Redirect, fehlender/abgelaufener/anderer Nutzer-State, gefälschte UserInfo, nicht verifizierte E-Mail, fehlende/zu breite Scopes, abgelaufener/widerrufener Refresh Token sowie Reconnect-/Disconnect- und Auditpfad negativ testen.
3. Google-/Azure-Provider-Metadaten, erlaubte Redirect-URLs, PKCE-/Nonce-/Issuer-/Audience-Verhalten und Account-Linking-Einstellungen aus Supabase-/Provider-Konsolen read-only exportieren und den produktiven Zustand dokumentieren.
4. Prüfen, ob ein getrenntes eigenes OAuth-Server-Produktmerkmal aktiviert oder geplant wird; dann die N/A-Entscheidung für V10.4, V10.6 und V10.7 aufheben und vollständig neu bewerten.
5. OAuth- und Provider-Logs auf Codes, Access-/Refresh-/ID-Tokens, Client Secrets, State-Werte und personenbezogene Claims untersuchen.
