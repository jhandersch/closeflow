# OWASP ASVS 5.0.0 V9 – Self-contained Tokens

Stand: 2026-12-10. Prüfbasis ist Kapitel V9 des fest angehefteten OWASP-ASVS-Releases `v5.0.0_release`. Alle sieben Anforderungen mit Mindestlevel 1 oder 2 sind einzeln bewertet. Originaltexte stehen im [offiziellen ASVS-Release](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json); dieses Dokument erfasst IDs und Prüfergebnisse.

## Befund

CloseFlow verwendet Supabase Auth als Tokenaussteller und Tokenverifizierer. Die serverseitige Route-Factory übergibt Bearer-Tokens an den Supabase-Client; `getRouteUser()` holt den Nutzer mit `supabase.auth.getUser()`. Middleware validiert Cookie-Sitzungen über `getUser()`. Es gibt keinen app-eigenen JWT-Aussteller und keinen installierten direkten JWT-Verifikationspfad in den Auth-Routen. Der AAL-Helfer dekodiert das JWT-Payload lediglich, um den `aal`-Wert zu lesen; AAL2 wird nur ausgegeben, wenn `has_active_aal2_session` serverseitig erfolgreich und true zurückgibt. Fehler fallen auf AAL1 zurück.

Read-only Production-Dashboardbefund (JWT Keys): Der aktuelle Signaturschlüssel ist **ECC (P-256)**; ein **HS256 (Shared Secret)**-Schlüssel wird als früher verwendet angezeigt und bleibt noch zur Verifikation nicht abgelaufener Tokens vorhanden. Es wurden weder Schlüsselmaterial noch Schlüsselwerte geöffnet, kopiert oder geändert. Supabase dokumentiert das Legacy-JWT-Secret als früher gemeinsam genutzten Schlüssel für User-Tokens und `anon`/`service_role`; neue asymmetrische Signaturschlüssel werden getrennt von publishable/secret API Keys verwaltet ([Supabase JWT Signing Keys](https://supabase.com/docs/guides/auth/signing-keys)).

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|---|
| V9.1.1 | 01.06; 12.05 | Partial | App-Routen rufen `supabase.auth.getUser()` auf und Middleware validiert Cookie-Sitzungen über denselben Auth-Service. Keine abgeschlossene Negativmatrix mit manipulierten/unsignierten JWTs über alle API- und direkten PostgREST-Pfade. |
| V9.1.2 | 01.06; 01.12 | Partial | Production JWT Keys zeigt aktuellen ECC-P-256-Schlüssel sowie einen früheren HS256-Schlüssel zur Verifikation noch nicht abgelaufener Tokens. Supabase prüft Provider-JWTs; vollständiger Nachweis der erlaubten Algorithmen und des Übergangsverhaltens fehlt. |
| V9.1.3 | 01.06; 01.12 | Partial | Schlüssel stammen aus dem Supabase-Auth-Projekt und seiner konfigurierten JWKS-/Legacy-Verifikation; die App vertraut keinen Token-advertisierten `jku`/`x5u`-/`jwk`-URLs. Provider-Key-Inventory, Rotation und falscher Issuer/Key sind nicht live negativ getestet. |
| V9.2.1 | 01.06; 01.07 | Partial | Provider-`getUser()` und Postgres prüfen Tokenakzeptanz; API-Access-TTL ist 3.600 s. Gezielte abgelaufene, `nbf`-/`exp`-manipulierte und widerrufene Token-Negativtests fehlen. |
| V9.2.2 | 01.06; 12.05 | Partial | Route-Handler validieren ein übergebenes Bearer-Token mit Supabase `auth.getUser()` und die App übergibt keine ID-Tokens als eigene Authentisierung. Access-/ID-/Refresh-Token-Verwechslung und Callback-Sonderpfade sind nicht vollständig live getestet. |
| V9.2.3 | 01.06; 02.09; 02.10 | Partial | Supabase-Auth/PostgREST sind die Token- und Resource-Server-Grenzen; ausgewählte RLS- und Auth-Contracts bestehen. Ein Production-Negativtest mit falschem `aud` sowie vollständiger Nachweis aller API-/DB-Audienceprüfungen fehlen. |
| V9.2.4 | 01.06; 01.12 | Partial | Supabase dokumentiert das frühere Legacy-JWT-Secret als gemeinsamen Signaturschlüssel für User-Tokens und `anon`/`service_role`; aktuell sind neue ECC-P-256- und frühere HS256-Keys sichtbar. Audience-/Rollen-Trennung aller aktiven Legacy- und neuen Tokenklassen ist nicht vollständig belegt. |

## Tests und Production-Restpunkte

Ein statischer Verifikations-Contract prüft, dass Route-Nutzeridentität vom Supabase-Auth-Service bestätigt wird, Cookie-Middleware `getUser()` aufruft und ein dekodierter `aal2`-Claim ohne aktive serverseitige Session nicht genügt. Die bisherigen API-Auth-Surface-Contracts scannen außerdem alle API-Methoden auf explizite Authentifizierungs-/Public-Guards. Diese Contracts beweisen keine Provider-Signaturvalidierung und ersetzen keine Tests mit manipulierten, abgelaufenen oder falschaudienzierten Tokens.

Es wurden keine Produktions-Token, Schlüsselwerte oder Nutzerinhalte ausgelesen; es wurden keine Anmeldungen, Schlüsselrotationen oder Auth-Änderungen ausgeführt.

## Release-Restpunkte

1. Mit synthetischem lokalem Auth-Konto manipuliertes/unsigniertes Token, falsche Signatur, unbekannten `kid`, falschen Issuer, abgelaufenes `exp` und zukünftiges `nbf` über `/auth/v1/user`, Route Handler und PostgREST negativ testen.
2. Production-Key-Rotation abschließen oder den vorgesehenen Übergang dokumentieren: welcher alte Schlüssel wird noch akzeptiert, wann laufen alle darauf signierten Tokens ab, und wie wird die Altverifikation widerrufen.
3. `aud`, `role`, Issuer und Tokenzweck für Nutzer-, `anon`, `service_role`- und Refresh-Pfade inventarisieren; falsche Audience und Token-Verwechslung an Auth, PostgREST und Storage negativ testen.
4. OAuth-Callback, MFA-AAL und direkter Bearer-/Cookie-Auth-Pfad gegen denselben Token-Validierungsvertrag prüfen.
5. Provider-Key-/JWKS-Readback und Negativtest auf isoliertem lokalen Supabase-Stack automatisieren.
