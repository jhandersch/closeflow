# OWASP ASVS 5.0.0 V4 – API and Web Service

Stand: 2026-12-10. Prüfbasis ist Kapitel V4 des fest angehefteten OWASP-ASVS-Releases `v5.0.0_release`. Alle zehn Anforderungen mit Mindestlevel 1 oder 2 wurden einzeln auf CloseFlow-Code, Hosting-/Datenbankkonfiguration und verfügbare lokale/Production-Tests abgebildet. Originaltexte werden nicht kopiert; IDs und Bewertungen stehen im [CSV-Crosswalk](./asvs-5-l2-requirements.csv).

## Ergebnis

V4.1.2 ist **Open**: Vercel leitet im Production-Edge auch den nicht browsergestützten API-Pfad `/api/health` von HTTP mit 308 zu HTTPS weiter. Dies erfüllt ASVS nicht, das transparente Weiterleitung für nicht browsergestützte Endpunkte ausschließen soll. V4.1.1, V4.1.3 und V4.2.1 bleiben **Partial**. GraphQL und WebSocket-Anforderungen sind auf Basis des aktuellen App- und Production-DB-Umfangs **N/A** (sechs Anforderungen). Keine Compliance wird beansprucht.

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|---|
| V4.1.1 | 03.11, 04.04, 04.16 | Partial | JSON-Antworten werden regulär über `NextResponse.json` erstellt; der Datei-Download setzt `application/octet-stream`, `Content-Length` und `nosniff`. Production-Probes erhielten für `/api/health` über die HTTP-zu-HTTPS-Antwort `text/plain` und für einen blockierten API-POST `application/json`. Das belegt einzelne Pfade, keine vollständige Content-Type-/Body-Matrix aller 76 Handler, Fehler- und Edge-Antworten. |
| V4.1.2 | 03.09, 12.01 | Open | Read-only Production-GET `http://www.closeflowapp.de/api/health` antwortete `308 Permanent Redirect` mit `Location: https://www.closeflowapp.de/api/health`. Der Endpoint ist ein API-/Monitoring-Service und kein manuell im Browser verwendeter Inhaltsendpunkt. Vercel leitet HTTP nach eigener Beschreibung generell zu HTTPS weiter. Für ein konformes Ziel muss der unverschlüsselte Aufruf am ersten kontrollierten Edge abgewiesen werden, ohne Methode/Body transparent weiterzuleiten; die nötige Edge-/Ingress-Lösung ist weder konfiguriert noch freigegeben. Keine Einstellung wurde verändert. Dieser Befund ist Release-relevant und muss im Releaseplan geschlossen oder formal als Abweichung behandelt werden. |
| V4.1.3 | 04.03, 04.06 | Partial | Vercel dokumentiert `x-forwarded-host` als identisch mit `host`, überschreibt `x-forwarded-for` und setzt `x-real-ip` auf die Client-IP. Die Production-Negativprobe mit POST auf einen nicht existierenden Pfad, `Origin: https://evil.example`, `Sec-Fetch-Site: cross-site` und gefälschtem `x-forwarded-host: evil.example` wurde mit 403 blockiert. Das stützt die Proxy-Vertrauensgrenze auf Vercel; andere Zwischenproxies, Header-Matrix und Produktionspfade mit IP-basiertem Rate-Limit bleiben offen. |
| V4.2.1 | 04.04, 12.06 | Partial | `src/proxy.ts` und `src/lib/inputLimits.ts` begrenzen API-Schreibbodys vor Handlerausführung anhand deklarierter und tatsächlich gestreamter Länge; die vorhandenen Tests prüfen fehlendes/fehlerhaftes `Content-Length`, Chunked-Body und Request-Erhalt. Es gibt keinen controlled Test für mehrdeutige HTTP/1-Framing-Header oder widersprüchliche HTTP/2-Frames über den gesamten Vercel-/Next-/Function-Pfad. Parsing an der Hostinggrenze und alle Protokollversionen müssen providerseitig belegt bzw. gezielt getestet werden. |
| V4.3.1 | – | N/A | Es gibt keinen produktseitigen GraphQL-Client oder GraphQL-Resolver im `src`-Tree. Read-only Production-Katalogabgleich zeigt `pg_graphql` als verfügbares, aber nicht installiertes PostgreSQL-Extension (`installed_version` leer). Damit gibt es im aktuellen CloseFlow-Systemumfang keine GraphQL-Queryfläche für ein GraphQL-Kostenlimit. Bei Installation/Aktivierung neu bewerten. |
| V4.3.2 | – | N/A | Gleicher Scope-/Production-Nachweis wie V4.3.1: keine GraphQL-Route/Resolver; `pg_graphql` ist nicht installiert. Damit gibt es keine produktive GraphQL-Introspection, die abzuschalten wäre. Bei Installation/Aktivierung neu bewerten. |
| V4.4.1 | – | N/A | Im Produktcode wird keine WebSocket-Verbindung geöffnet (`supabase.channel`/`RealtimeChannel` nicht verwendet). Die transaktionale Production-Abfrage von `pg_publication_tables` für `supabase_realtime` gab keine veröffentlichten Tabellen zurück. Der lokale Supabase-Stack aktiviert den Realtime-Dienst standardmäßig, aber dieser wird von CloseFlow derzeit nicht als Produktfunktion benutzt. Bei Channels, Socket-Servern oder Publikationen neu bewerten. |
| V4.4.2 | – | N/A | Kein produktseitiger WebSocket-Handshake und keine Subscription vorhanden; deshalb gibt es aktuell keine CloseFlow-Origin-Allowlist für WebSockets. V4.4.1-Nachweis gilt. |
| V4.4.3 | – | N/A | Kein CloseFlow-WebSocket-Kanal mit eigener Sessionverwaltung vorhanden; der Umfang verwendet Supabase-HTTP-/Cookie-/Bearer-Mechanismen. Bei einem Socket-Kanal ohne bestehende HTTPS-Session neu bewerten. |
| V4.4.4 | – | N/A | Kein dediziertes WebSocket-Sessiontoken und kein Übergang aus einer HTTPS-Session zu einem CloseFlow-WebSocket vorhanden. V4.4.1-Nachweis gilt. |

## Tests und Live-Nachweise

Am 2026-12-10 bestand die V4-nahe Contract-Suite (API-Auth-Surface, Request-Body-Limits, CSRF-Guard und Supabase-Storage-/Realtime-Konfiguration) im gebündelten Lauf mit **14/14** Tests. Die Contracts sind kein vollständiger Authentifizierungs-/Autorisierungs- oder HTTP-Smuggling-Test.

Production-Read-only-Probes:

- HTTP `GET /api/health`: 308 zu HTTPS; Antwort hat `Content-Type: text/plain`.
- POST mit gefälschtem Cross-Site-Origin und `x-forwarded-host` auf einen nicht existierenden `/api`-Pfad: 403 `application/json`; keine Route wurde erreicht und es wurde kein Datenzugriff ausgeführt.
- Cross-Site-403-Antwort trug `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `nosniff`, `X-Frame-Options: DENY`, CSP und Referrer-/Permissions-Policy. Die CSP im derzeitigen Production-Commit nutzt weiterhin `base-uri 'self'`; die härtere `'none'`-Änderung ist noch nicht deployed.
- Production-Supabase-Extensionliste: `pg_graphql` nicht installiert. `supabase_realtime`-Publication enthält keine Tabellen.

Die Checks waren read-only. Es wurde keine Production-Konfiguration, Datenbank oder Kundendaten verändert oder ausgegeben.

## Quellen

- [OWASP ASVS 5.0.0, angeheftete maschinenlesbare Prüfbasis](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json)
- [Vercel: Request headers](https://vercel.com/docs/headers/request-headers)
- [Vercel: HTTPS is automatically enforced on deployments](https://vercel.com/academy/vercel-firewall/whats-already-on)
