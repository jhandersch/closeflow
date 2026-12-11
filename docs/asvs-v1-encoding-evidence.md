# ASVS 5.0.0 V1 – Encoding and Sanitization

Stand: 2026-12-10. Prüfbasis: offizieller OWASP-ASVS-Release `v5.0.0_release`, Kapitel V1. Alle 27 Anforderungen mit Mindestlevel 1 oder 2 wurden gegen aktuellen Produktcode und Tests einzeln bewertet. Originaltexte werden nicht kopiert; stabile IDs und Level stehen im [CSV-Crosswalk](./asvs-5-l2-requirements.csv).

## Ergebnis

- 14 Anforderungen: begründet **N/A** für den aktuellen CloseFlow-Umfang.
- 13 Anforderungen: **Partial**; Nachweise sind vorhanden, aber mindestens ein geforderter Pfad/Test ist noch offen.
- 0 Anforderungen: **Met**. Die unten aufgeführten Contract-/Regressionstests ersetzen keine vollständige Browser-/Providerprüfung.

| ASVS-ID | CloseFlow-Kontrolle | Ergebnis | Prüfung und Evidenz / offene Arbeit |
|---|---|---|---|
| V1.1.1 | 02.08, 03.05, 03.16 | Partial | Next decodiert Dynamic-Segmentwerte im Route-Matcher; die Kundendetailseite dekodierte danach ein zweites Mal. Der zweite Decode ist entfernt (`customerRouteParam.ts`); Regression erhält Prozentzeichen und Prozentsequenzen (2/2). Vollständiger Abgleich aller Decode-/Parserpfade und Normalisierungsreihenfolge bleibt offen. |
| V1.1.2 | 03.02, 03.07, 03.11 | Partial | Der Quellcode-Sink-Contract findet genau einen `dangerouslySetInnerHTML`-Sink: das statische Theme-Skript im Root-Layout, ohne Interpolation und mit CSP-Nonce. Direkte `innerHTML`/`outerHTML`/`document.write`-Sinks fehlen. E-Mail-/Exportkontexte und Browser-XSS-Tests bleiben offen. |
| V1.2.1 | 03.02, 03.07 | Partial | React rendert CRM-Titel, Beschreibungen, Suchbegriffe und Fehlermeldungen als escaped Text; das Quellcodeinventar deckt die Raw-HTML-/DOM-Sinks ab. Kontextbezogene Tests von Attributen, URLs, CSS-/HTML-/Header- und E-Mail-Senken fehlen weiter. |
| V1.2.2 | 03.04, 03.13, 03.16 | Partial | `sanitizeNextPath`, `URLSearchParams` und `encodeURIComponent` sind vorhanden; Safe-Redirect-Contracts decken externe Schemes und Hosts ab. Vollständiger dynamischer URL-Sink- und Protokoll-Allowlist-Abgleich fehlt. |
| V1.2.3 | 03.02, 03.05, 03.07 | Partial | Das einzige Inline-Skript ist ein statischer Template-String ohne `${}`-Interpolation; der Release-Gate-Contract fixiert das. JSON-/Script-/Callback-Kontexte in vollständigen Browserantworten sind nicht exhaustiv negativ getestet. |
| V1.2.4 | 02.07, 03.05 | Partial | Supabase Query Builder/RPC-Argumente statt SQL-Konkatenation; Contract für den einzigen dynamischen SQL-Pfad besteht. `database-sql-injection-contract` bestand 1/1. Vollständige Routen-/RPC-/Migration-Abdeckung, Fuzzing und aktuelle Live-Negativtests fehlen. |
| V1.2.5 | — | N/A | Laufzeitcode enthält keine Betriebssystem-Aufruf-/Shell-Funktion. `child_process`, `exec`, `spawn` und Varianten wurden im `src`-Laufzeitpfad nicht gefunden. Build-/Testskripte sind keine vom Produkt verarbeitete Nutzerfunktion. |
| V1.2.6 | — | N/A | Kein LDAP-Client, keine LDAP-Verbindung und keine LDAP-Abfrage in Anwendungscode oder Abhängigkeitsmanifest. |
| V1.2.7 | — | N/A | Keine XPath-Abfragen oder nutzergesteuerte XPath-Ausdrücke im Produktcode. XLSX wird separat als untrusted parser in V1.5 bewertet. |
| V1.2.8 | — | N/A | Kein LaTeX-Prozessor oder LaTeX-Rendering in Produktcode oder Abhängigkeiten. |
| V1.2.9 | — | N/A | Kein nutzergesteuerter Regex-Pattern-Sink. `new RegExp` im deutschen Textformatter interpoliert nur feste App-Wörter und feste Konjugationstabellen. |
| V1.3.1 | — | N/A | Kein WYSIWYG-Editor und kein Eingabefeld, das HTML als HTML akzeptiert. CRM-Notizen und Beschreibungen werden als Text behandelt. |
| V1.3.2 | — | N/A | Kein `eval`, `new Function` oder sonstiger Laufzeit-Codegenerator für Nutzereingaben im Produktcode. |
| V1.3.3 | 02.08, 03.05, 03.06 | Partial | Request-Body-, CSV-, Datei- und Feldgrenzen sowie serverseitige Schemas bestehen die zugehörigen Contracts. Der vollständige Feld-/Query-/Multipart-Abgleich über alle API-Routen ist offen. |
| V1.3.4 | 03.06, 03.07 | N/A | Die Upload-Allowlist akzeptiert PDF, PNG, JPEG und UTF-8-Text, keine SVG. Signatur-/Endungsabgleich und Ablehnung nicht unterstützter bzw. spoofed Dateien bestehen in der Workspace-File-Policy-Suite (2/2). |
| V1.3.5 | — | N/A | Keine nutzergesteuerten Markdown-, CSS-, XSL-, BBCode- oder vergleichbaren Ausdrucks-/Template-Inhalte werden ausgewertet. Eingabefelder bleiben Text; E-Mail-Templates sind statisch. |
| V1.3.6 | 03.04, 03.05 | Partial | Der Avatar-URL-Abruf ist entfernt. Der einzige direkte serverseitige `fetch` unter API-Routen ist nun gegen `NEXT_PUBLIC_SITE_URL` gebunden statt den Request-Host zu übernehmen; Production-Origin muss HTTPS sein. Provider-SDK-Ziele kommen aus Operator-Konfiguration. Vollständige SDK-/Redirect-/DNS-Auflösung-/Egress-Kontrolle und Live-Netzwerk-Negativtests fehlen. |
| V1.3.7 | — | N/A | Keine Templates werden aus Nutzereingaben erzeugt oder kompiliert. Statische E-Mail-Templates escapen dynamische Werte. |
| V1.3.8 | — | N/A | Java/JNDI gehört nicht zum TypeScript-/Next-Stack; keine JNDI-Abhängigkeit oder Abfrage gefunden. |
| V1.3.9 | — | N/A | Kein Memcached-Client und kein Memcache-Sink im Produktcode oder Abhängigkeitsmanifest. |
| V1.3.10 | — | N/A | Kein nutzergesteuerter Format-String-Interpreter gefunden. Formatierung erfolgt über feste App-Logik/Intl-APIs. |
| V1.3.11 | 03.02, 03.05, 03.07 | Partial | Resend nutzt ein strukturiertes E-Mail-API; Google-Gmail-Rohmail baut Header aus Nutzereingaben sicher. Der CRLF-Header-Injection-Contract ist in `tests/integrations.test.mjs`; weitere Empfänger-, Betreff- und Template-Einträge brauchen systematischen Audit. |
| V1.4.1 | — | N/A | CloseFlow-Anwendungscode ist TypeScript/JavaScript im speichersicheren Node-/Browser-Runtime-Modell; es gibt keine manuelle Pointerarithmetik oder eigene unmanaged Copy-Funktion. |
| V1.4.2 | 02.08, 03.05, 03.06 | Partial | Größen-, Längen-, Datums- und Wertebereichsprüfungen existieren. Nicht alle Summen, Zähler, Limits und numerischen API-Eingaben wurden auf Überlauf-/Präzisionsgrenzen geprüft. |
| V1.4.3 | 02.08, 03.06, 03.07 | Partial | Die verwaltete Runtime schützt vor direktem Zugriff auf freigegebenen Pointer. Explizite Stream-/Response-/Ressourcenfreigabe sowie native/transitive Bibliotheken sind nicht vollständig inventarisiert. |
| V1.5.1 | 02.08, 03.06 | Partial | Der XLSX-Import verarbeitet nicht vertrauenswürdige Dateien clientseitig mit einer Drittanbieterbibliothek; Request-/Dateigröße ist begrenzt. Tests gegen XXE, fehlerhafte Archive, Dekompressionsbomben sowie Parser-/Dependency-Konfiguration fehlen. |
| V1.5.2 | 02.08, 03.05, 03.06 | Partial | JSON wird durch Routen-/Schemas validiert; CSV-Parser weist unvollständige Quotes zurück und Importgrenzen sind vorhanden. Sämtliche JSON-/XLSX-/AI-Deserialisierungspfade und verwirrende Objektstrukturen sind nicht vollständig geprüft. |

## Ausgeführte Tests

Der gezielte Contract-Lauf am 2026-12-10 bestand **27/27**: CSV-Parsing/Formula-Injection (5), Datei-/Exportkontrollen (1), File-Policy (2), Request-Validierung (2), SQL-Injection-Vertragsprüfung (1), AI-Eingabe-/Prompt-Guards (5), Kundensegment-Decoding (2), Integration-/E-Mail-Headerinjection (7) und Safe-Redirect (2). TypeScript `tsc --noEmit` lief erfolgreich. ESLint für den Kundendetailpfad, Helper und Regressionstest hatte 0 Fehler und 2 bereits bestehende Warnungen in der Kundendetailseite (unused `locale`, `setState` im Effect).

Der Testlauf belegt nicht die fehlenden Laufzeit-/Browser-/Provider- und Vollständigkeitsprüfungen oben. Das vollständige V1-Ergebnis bleibt deshalb 13-mal **Partial**; keine V1-Anforderung wird als erfüllt gezählt.

## XSS-Sink-Nachprüfung 2026-12-11

Der vollständige TypeScript-/JavaScript-Quellcode-Scan unter `src` findet als Raw-HTML-/DOM-Sink nur `dangerouslySetInnerHTML` in `src/app/layout.tsx`; `.innerHTML =`, `.outerHTML =` und `document.write()` wurden nicht gefunden. Das Inline-Skript liest `closeflow_theme` und setzt ausschließlich `light` oder `dark` als Themeattribut; es enthält keine dynamische String-Interpolation und erhält den Request-Nonce. React-Suchergebnis-Titel/Untertitel werden als Text gerendert. Die Such-API erzeugt Ergebnislinks mit festen internen Routen (`/leads/<UUID>`, `/customers/<URL-kodierter Schlüssel>`) und einer statischen Seitenliste; Nutzerdaten werden nicht als Route/Origin übernommen.

Der `security-release-gate-contract` scannt jetzt alle Produktquellen und failt bei neuen Raw-HTML-Sinks, geänderter Script-Interpolation oder nicht erwarteter Such-Link-Konstruktion. Die drei Contracts bestehen 3/3. Das ist eine statische Regression, kein Browser-Red-Team: CSP-/DOM-Parsing in realen Browsern, sämtliche E-Mail- und Exportkontexte sowie authentifizierte Production-Seiten bleiben offen.

## SSRF-Nachprüfung 2026-12-11

Der Code-Scan findet genau einen direkten serverseitigen `fetch` unter API-Routen: Onboarding ruft beim Demo-Quickstart `/api/demo/seed` auf und übermittelt dafür das authentifizierte Bearer-Token. Zuvor wurde die Ziel-Origin aus `request.url` abgeleitet; ein manipulierter Host konnte dadurch die Token-Zieladresse beeinflussen. Das ist behoben: `getTrustedAppOrigin()` verwendet ausschließlich `NEXT_PUBLIC_SITE_URL`, verlangt in Production HTTPS und lehnt Credentials, Pfad, Query, Fragment und Loopback ab. Fehlt die Variable in Production, wird der Aufruf fail-closed abgewiesen; lokale Entwicklung ohne URL bleibt auf `http://localhost:3000`. Test `test:ssrf-url-contract` prüft Konfiguration und verhindert, dass die Onboarding-Route wieder `request.url` als ausgehendes Ziel verwendet; 3/3 bestanden. TypeScript, gezieltes ESLint und `git diff --check` bestanden.

Das ist kein vollständiger Egress-Nachweis: Provider-SDK-Aufrufe nutzen administrativ konfigurierte Endpoints; deren Host-Allowlist, DNS/IP-Rebinding-Schutz und Laufzeit-Redirects sowie ein Vercel-egress-Probe sind offen.
