# OWASP ASVS 5.0.0 V3 – Web Frontend Security

Stand: 2026-12-10. Prüfbasis ist Kapitel V3 des fest angehefteten OWASP-ASVS-Releases `v5.0.0_release`. Alle 19 Anforderungen mit Mindestlevel 1 oder 2 wurden einzeln auf CloseFlow-Code, Konfiguration, verfügbare Contracts und den dokumentierten Providerumfang abgebildet. Originaltexte werden nicht kopiert; die IDs und Bewertungen stehen im [CSV-Crosswalk](./asvs-5-l2-requirements.csv).

## Ergebnis

18 Anforderungen bleiben **Partial**; V3.5.5 ist für den aktuellen Produktumfang begründet **N/A**. Kein Punkt wird als Met bewertet, weil Browser-/Deployment-Nachweise fehlen und mehrere Kontrollen nur teilweise umgesetzt oder nicht vollständig über alle Routen belegt sind.

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|---|
| V3.2.1 | 03.02, 03.07 | Partial | Die Quellcode-Inventur findet keinen direkten `innerHTML`-/`outerHTML`-/`document.write`-Sink und genau ein `dangerouslySetInnerHTML`: das feste, nicht interpolierte Theme-Skript in `src/app/layout.tsx`. Der Release-Gate-Contract schützt diesen Zustand. Vollständige Browser-/E-Mail-/Export-Negativtests fehlen. |
| V3.2.2 | 03.02, 03.07 | Partial | React-Text wird escaped; Suchlinks stammen aus festen internen Routen oder einer statischen Route-Liste. Dynamische Origin-/URL-Attribute sowie sämtliche Client-/E-Mail-Kontexte sind nicht vollständig in Browser-Tests abgedeckt. |
| V3.3.1 | 03.18 | Partial | Supabase dokumentiert den Standardnamen `sb-<project_ref>-auth-token`; CloseFlow verwendet `@supabase/ssr` ohne explizite Cookie-Optionen in Browser-, Server- und Middleware-Clients. Effektive `Set-Cookie`-Attribute wurden lokal/auf Preview/Production nicht erfasst. |
| V3.3.2 | 03.18 | Partial | `SameSite` wird im Projekt nicht explizit konfiguriert. Supabase empfiehlt `Lax` als sinnvollen Standard; tatsächliche Attribute und OAuth-/Callback-Kompatibilität sind nicht mit Antwortheadern und Browserflüssen belegt. |
| V3.3.3 | 03.18 | Partial | Der dokumentierte Supabase-Standardcookie hat keinen `__Host-`-Präfix. CloseFlow setzt keinen eigenen Präfix; Host-only-Verhalten, HTTPS und ein möglicher sichere Migrationspfad einschließlich Chunk-Cookies sind nicht abgenommen. |
| V3.3.4 | 03.18 | Partial | Der Browser-Supabase-Client greift auf die Session-Cookies zu. Supabase erklärt, dass `HttpOnly` bei einer reichhaltigen Client-JavaScript-Anwendung nicht praktikabel ist, weil der Client die Refresh-Session lesen muss. Die Abweichung braucht eine dokumentierte Architektur-/Risikoentscheidung oder eine server-only Auth-Architektur; kein `HttpOnly`-Claim wird gemacht. |
| V3.4.1 | 03.09, 03.11 | Partial | `next.config.ts` setzt für Production `Strict-Transport-Security: max-age=63072000; includeSubDomains`. Domains, Subdomains, Fehler-/Providerantworten und der tatsächlich ausgelieferte Production-CDN-Header sind nicht vollständig geprüft. |
| V3.4.2 | 03.10, 04.06 | Partial | Es gibt keine permissive globale `Access-Control-Allow-Origin`-Konfiguration. CSRF prüft Cross-Site-Write-Requests. Eine vollständige Route-/Origin-Allowlist samt OPTIONS-Preflight- und Browserabnahme liegt nicht vor. |
| V3.4.3 | 03.08 | Partial | Seiten-CSP nutzt pro Request Nonce, `strict-dynamic`, `object-src 'none'` und `frame-ancestors 'none'`; API-CSP ist nicht ausführbar. `base-uri` wurde von `'self'` auf `'none'` verschärft. `style-src 'unsafe-inline'`, Worker-/Seitenkompatibilität, eingeloggte Seiten und Production-CDN bleiben zu prüfen. |
| V3.4.4 | 03.11 | Partial | `X-Content-Type-Options: nosniff` ist in `next.config.ts` konfiguriert. Der Header ist nicht für jede Produktions-/Fehler-/CDN-Antwort erneut belegt. |
| V3.4.5 | 03.11 | Partial | `Referrer-Policy: strict-origin-when-cross-origin` ist konfiguriert. Link-/Redirect-/E-Mail-Tokenflüsse sowie ausgelieferte Fehler- und Production-Antworten brauchen noch einen gezielten Leakage-Test. |
| V3.4.6 | 03.11, 03.17 | Partial | CSP enthält `frame-ancestors 'none'`; zusätzlich `X-Frame-Options: DENY`. Vercel-Preview-Evidenz existiert historisch; Production und vollständige Seiten-/Fehlerantworten wurden in diesem V3-Lauf nicht geprüft. |
| V3.5.1 | 03.18, 04.06 | Partial | `src/proxy.ts` blockiert cookie-authentifizierte POST/PUT/PATCH/DELETE global anhand exaktem `Origin` gegen `request.nextUrl.origin` oder `Sec-Fetch-Site: same-origin`; fehlende/mehrdeutige Same-Origin-Belege failen closed. Exemptions: Authorization-Header sowie `/api/cron/` (eigene Secret-Auth) und ausschließlich der exakte `/api/stripe/webhook`-Pfad (Signaturprüfung). Alle Browser-/Produktionsmissbrauchstests fehlen weiterhin. |
| V3.5.2 | 03.10, 04.06 | Partial | Der Standardpfad stellt keine permissive CORS-Origin-Allowlist bereit, und CSRF-Checks sind vorhanden. OPTIONS-Verhalten und tatsächliche Preflight-Ablehnung/Erlaubnis je API-Route wurden nicht als HTTP-/Browsermatrix geprüft. |
| V3.5.3 | 03.15, 04.01 | Partial | Der CSRF-Guard behandelt nur POST/PUT/PATCH/DELETE. Eine vollständige Prüfung aller API-GET/HEAD-Endpunkte auf versteckte Mutationen und aller sensiblen Schreibpfade auf ausschließlich unsichere Methoden steht aus. |
| V3.5.4 | 03.11, 03.17 | Partial | Repository und Deployment-Konfiguration wurden auf eine einzelne CloseFlow-Webanwendung ausgerichtet; getrennte Anwendungen auf anderen Hosts und deren Vertrauensgrenzen sind nicht vollständig katalogisiert. |
| V3.5.5 | – | N/A | Repository-Scan nach `postMessage`, `MessageEvent`, `onmessage` und Message-Event-Listenern findet keine Produktkommunikation über `window.postMessage`. Es gibt damit im aktuellen CloseFlow-Produkt keine Message-Origin-/Payload-Vertrauensgrenze. Bei Einführung eines solchen Kanals ist diese Bewertung aufzuheben. |
| V3.7.1 | 03.02, 03.11 | Partial | Die Anwendung nutzt Next.js/React/TypeScript und aktuelle Browser-Webplattformen. Eine freigegebene Browser-/Client-Supportmatrix samt Sicherheitsanforderungen, EOL-Regel und Kompatibilitätstests fehlt. |
| V3.7.2 | 03.16 | Partial | `src/lib/safeRedirect.ts` erlaubt ausschließlich gleichursprüngliche relative Ziele und weist externe/mehrdeutige Pfade ab; `tests/safe-redirect.test.mjs` prüft wichtige Negativfälle. Vollständiger Abgleich sämtlicher OAuth-, Invite- und Login-Callbacks inklusive hartcodierter Providerziele fehlt. |

## Codeänderung und Tests

ASVS V3.4.3 verlangt eine restriktive `base-uri`-Direktive. Die dynamische Seiten-CSP und die statische Basis-CSP verwendeten zuvor `base-uri 'self'`; es gibt im `src`-Tree kein `<base>`-Element. Beide Richtlinien setzen nun `base-uri 'none'`. Die vorhandenen CSP- und API-CSP-Contracts erwarten diese Sperre.

Die fokussierten Tests `tests/csp.test.mjs`, `tests/api-auth-surface-contract.test.mjs`, `tests/csrf.test.mjs` und `tests/safe-redirect.test.mjs` bestanden **12/12**; `tsc --noEmit` und `git diff --check` liefen erfolgreich. Ein lokaler GET-Smoke am Next-Devserver bestätigte `/login` mit 200 und Nonce-CSP inklusive `base-uri 'none'`; `/api/health` lieferte 503 wegen nicht erreichbarem Shared Rate Limiter, aber die JSON-Antwort enthielt die statische API-CSP einschließlich `base-uri 'none'` und `Cache-Control: private, no-store`. Das ist ein Headernachweis, kein grüner Healthcheck. Der lokale Devserver wurde anschließend gestoppt. Eine spätere Production-Probe gegen `main` bestätigte auf einer Cross-Site-403-API-Antwort die bestehende Konfiguration mit `base-uri 'self'`; die Verschärfung auf `'none'` befindet sich bis zu einem kompatiblen Deploy nur im Feature-Branch. Diese Code-/Loopback-Nachweise ersetzen weder Browser-XSS-/CSRF-Tests noch eine vollständige Produktions-Header- und Cookie-Attribut-Probe.

## Quellen

- [Supabase: Creating a Supabase client for SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client) – Cookie-Name, Browser-/Server-Client und `Set-Cookie`-Cacheverhalten.
- [Supabase: Advanced Auth guide](https://supabase.com/docs/guides/auth/server-side/advanced-guide) – Supabase-Einschätzung zu HttpOnly, SameSite und SSR-Cookies.
- [Next.js: `headers` in `next.config`](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers) – Reihenfolge/Matching statischer HTTP-Header.
- [OWASP ASVS 5.0.0 Release](https://github.com/OWASP/ASVS/tree/v5.0.0_release/5.0).

## XSS-Quellcode-Nachprüfung 2026-12-11

Alle Produktdateien unter `src` wurden nach Raw-HTML-/DOM-Sinks geprüft. Es gibt genau ein `dangerouslySetInnerHTML` (statischer Theme-Bootstrap im Root-Layout) und keine direkte `innerHTML`-/`outerHTML`-Zuweisung oder `document.write()`-Nutzung. Der Scriptinhalt ist ohne Interpolation, CSP-Nonce-geschützt und verwendet den `localStorage`-Wert nur nach einer `light`/`dark`-Allowlist. Suche rendert Ergebnistext als React-Text; die API erzeugt nur interne, vorgegebene Routen. Ein Contracttest schützt diese Grenzen und besteht im Release-Gate-Lauf 3/3. Browser-/E-Mail-/Exportkontexte bleiben als Teilbewertung offen.

## CSRF-Proxy-Nachprüfung 2026-12-11

Der globale Next.js-Proxy prüft CSRF vor Wartungs-/Routenbehandlung. Die Policy vergleicht jetzt Scheme, Host und Port des eingehenden `Origin` mit `request.nextUrl.origin`; wenn `Origin` fehlt, akzeptiert sie nur `Sec-Fetch-Site: same-origin`. Fehlende Origin-Metadaten sowie same-site-Subdomain-, Scheme- und Portabweichungen werden abgewiesen. Die Stripe-Ausnahme ist auf genau `/api/stripe/webhook` verengt; Cron bleibt als geschützte Route-Familie ausgenommen, deren Secret-Auth separat contract-getestet ist. `npm run test:csrf` besteht 12/12, darunter 6 CSRF-Tests; Cron-Auth 1/1. Das Testscript setzt `--test-isolation=none`, damit es auch in dieser Windows-Sandbox ohne `spawn EPERM` startet. Produktionsbrowser- und Cookie/Origin-Varianten bleiben offen.
