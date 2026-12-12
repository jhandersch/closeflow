# Wartungsmodus

Sperrt die gesamte App (alle Seiten und `/api/**`) mit einer „In Arbeit“-Seite (HTTP 503, `noindex`, `robots.txt` = Disallow).

## Einschalten
Vercel → Settings → Environment Variables (Production):

| Variable | Wert |
|---|---|
| `MAINTENANCE_MODE` | `on` |
| `MAINTENANCE_BYPASS_SECRET` | eigener zufälliger Zugangscode, mindestens 24 Zeichen (32+ empfohlen; nie committen) |

Danach Redeploy. Auf der Wartungsseite den Zugangscode eingeben. Bei Erfolg leitet CloseFlow zum normalen `/login` weiter. Das Passwort ersetzt weder das CloseFlow-Konto noch dessen MFA.

## Schutz des Wartungszugangs

- Das Formular sendet nur ein gleichursprüngliches URL-encoded POST an `/api/maintenance/access`; die globale CSRF-Prüfung bleibt aktiv.
- Produktionsversuche werden über den gemeinsamen Supabase-Rate-Limiter auf 5 je IP pro 15 Minuten begrenzt. Die IP wird nur als HMAC-Wert in den Rate-Limit-Schlüssel übernommen. Bei nicht verfügbarem Rate-Limiter wird fail-closed verweigert.
- Ein korrekter Code setzt ein HMAC-signiertes, 30 Minuten gültiges Cookie. Es ist `HttpOnly`, in Production `Secure`, `SameSite=Lax`, hostgebunden (`__Host-`) und auf `/` begrenzt. Danach ist weiterhin die normale Anmeldung samt MFA erforderlich.
- Die Wartungsseitenantwort enthält CSP, `no-store`, `noindex`, `nosniff` und `frame-ancestors 'none'`. Falsche/überlange Eingaben werden nicht reflektiert oder protokolliert.
- Der bisherige Header-Bypass `x-maintenance-bypass` ist entfernt; ein gespeicherter Code wird nicht länger an jeder Anfrage als Klartext-Header akzeptiert.

Ausschalten: `MAINTENANCE_MODE` löschen oder auf `off` setzen und redeployen. Zum normalen öffentlichen Betrieb ist der Wartungsmodus zu deaktivieren.

## Bleibt erreichbar
`/api/health`, `/api/cron/*` (CRON_SECRET-geschützt), `/api/stripe/webhook` (signaturgeprüft).

## Hinweis
Google-Verbindung und Anmeldung können mit dem Wartungscode gezielt getestet werden. Ein Deployment startet das Monitoring-Fenster neu. Der Zugangscode muss außerhalb des Repositories und außerhalb von Chat-/Issue-Texten als Vercel-Production-Secret gesetzt werden.
