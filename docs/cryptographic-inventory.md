# Kryptografisches Inventar – CloseFlow

Stand: 2026-12-11. Dieses Inventar deckt die im Repository gefundenen Anwendungsprimitive, sicherheitsrelevanten Zufallswerte und bekannten Provider-Schlüsselklassen ab. Es enthält absichtlich keine Schlüsselwerte, Tokens, Zertifikatsinhalte oder Benutzergeheimnisse. Die Prüfung umfasst `src/`, die zugehörigen Supabase-Migrationen und die vorhandenen Kryptografie-Verträge. Anbieterinterne Schlüsselgeneration und Zertifikatsrotation bleiben Managed-Service-Nachweise.

## Kryptografische Operationen

| Zweck | Primitive/Parameter | Einsatz und Speicherort | Nachweisstatus |
|---|---|---|---|
| Google OAuth-Credentials verschlüsseln | AES-256-GCM; strikt kanonischer Base64-32-Byte-Schlüssel; zufällige 12-Byte-IV; 16-Byte-Auth-Tag | `src/lib/integrations/crypto.ts` ist `server-only`; IV/Tag/Geheimtext liegen im Service-Role-only-Feld `user_integrations.encrypted_credentials` | 9 Integrationstests decken Server-only-Grenze, falschen Schlüssel, Tampering und ungültige Envelope-Formate ab; keine Key-ID und keine Rotation/Re-Encryption im Code |
| Google OAuth-`state` signieren | HMAC-SHA-256; 32-Byte Key | `src/lib/integrations/crypto.ts`; nutzt `INTEGRATIONS_STATE_HMAC_KEY`, derzeit Fallback zu `INTEGRATIONS_ENCRYPTION_KEY` | Zeitfenster 10 Minuten, Nutzerbindung, kanonische Base64URL, strikte Signaturform und konstanter Vergleich; separater Production-Key nicht provisioniert; Replay-/Cookie-Bindung nicht live abgenommen |
| Feedback-Link signieren | HMAC-SHA-256 mit `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/feedbackToken.ts`; signiert Workspace-ID und Ablaufzeit; Secret bleibt nur serverseitig | 256-Bit-Signaturausgabe und konstanter Vergleich; Schlüsselzweck ist derzeit mit Service-Role-Key gekoppelt |
| Einladungs- und MFA-Recovery-Tokens | Node CSPRNG `randomBytes`; 32 Byte Einladungstoken, 16 Byte je Recovery-Code; SHA-256 für Recovery-Code-Hashes | Workspace-Einladung als Bearer-Link und DB-Token; Recovery-Codes werden nur als Hash gespeichert | UUIDv4-Einladungstoken mit 122 zufälligen Bits wurde durch 32 zufällige Bytes (256 Bit) ersetzt; Recovery-Code-Erzeugung besitzt Regressionstest |
| CSP-Nonce | Web-Crypto CSPRNG `getRandomValues`; 16 Byte, Base64-kodiert | `src/lib/csp.ts`; einmaliger CSP-Wert pro Seitenrequest in Next Proxy | UUIDv4-Nonce mit 122 zufälligen Bits wurde durch 128 CSPRNG-Bits ersetzt; Test prüft dekodierte Länge und Nichtgleichheit |
| Recovery-Code-Verifikation | SHA-256 | `src/app/api/security/recovery-codes/*`; Hash wird mit Nutzer-ID gebunden und in `mfa_recovery_codes` gespeichert | Positiv-/Replay- und Nutzerbindung liegen in den Recovery-Contracts; Codewerte werden nicht protokolliert |
| Supabase OAuth-Login-Session/JWT | Aktuell ECC P-256; zuvor HS256 (Shared Secret) weiterhin für noch gültige alte Tokens akzeptiert | Supabase Auth Production-Projekt; eigener Token-Signer oder selbst verwaltete private Schlüssel sind nicht in CloseFlow | Read-only Dashboard zeigt aktuelle/previous Keytypen; kein Schlüsselmaterial gelesen; Migrationsende/Alt-Key-Widerruf fehlt |
| TLS, Datenbank- und Backup-Verschlüsselung | Von Vercel/Supabase/Google/Stripe verwaltete TLS-/AES-/Public-Key-Verfahren | Plattform- und Providergrenzen; einzelne Providerverfahren können außerhalb der Projekteinstellungen rotieren | Vertrauenswürdige TLS-Verbindung ist konfiguriert; Provider-Zertifikats-/Key-Lifecycle und vollständige Attestierungen fehlen |
| Passwort-Hashing | Supabase Auth verwaltetes bcrypt mit Salt | Kein Anwendungs-Passwortspeicher oder eigener Passwortvergleich in CloseFlow | Anbieterbeleg liegt bei Kontrolle 01.03; Parameter-/Algorithmusabweichung zu ASVS-Argon2id bleibt bewertet |
| Recovery-OTP-/TOTP-Cryptografie | Supabase Auth verwaltet TOTP-Faktoren; Tests erzeugen standardkonforme HMAC-SHA-1-TOTP-Werte | Produktionsfaktor-Secrets bei Supabase Auth, nicht im App-Datenmodell | Keine Faktor-Secrets geöffnet; produktive Rotation und Providerinterne Speicherung außerhalb der Repo-Prüfung |

## Schlüssel- und Secret-Übersicht

| Name/Klasse | Zweck | Bekannter Speicher-/Eigentümerbereich | Lifecycle-/Nutzungslücke |
|---|---|---|---|
| `INTEGRATIONS_ENCRYPTION_KEY` | AES-256-GCM für Google-Credentials | Vercel Production Secret | Kein Key-ID-Ciphertextformat oder ausgeführter Re-Encryption-/Restore-Drill |
| `INTEGRATIONS_STATE_HMAC_KEY` | Separate OAuth-State-Signatur | Im Code unterstützt; im letzten Vercel-Metadatenreadback nicht angelegt | Aktuell fällt der Code auf Integrationsschlüssel zurück; sicherer Provisionierungs-/Rotationslauf fehlt |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverseitiger Supabase-Adminzugriff; derzeit auch Feedback-HMAC-Schlüssel | Vercel Production Secret; nicht für Preview | Zwei unterschiedliche Aufgaben teilen einen langfristigen Schlüssel; Zugriffsreview und Notfallrotation nicht geübt |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google OAuth vertraulicher Client | Vercel/providerkonfiguriert | Secret-/OAuth-App-Rotation und Review der Google-Konsolenrechte fehlen |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe API-Client und Webhook-Signaturprüfung | Serverumgebung/Stripe | Getrennte Rotations-/Rollbackprobe fehlt |
| `RESEND_API_KEY` | Serverseitiger E-Mail-API-Schlüssel | Serverumgebung/Resend | Least-privilege- und Rotationsbeleg fehlt |
| `CRON_SECRET`, `MAINTENANCE_BYPASS_SECRET` | Cron-Endpunkte und Wartungszugang; letzterer signiert einen 30-Minuten-`HttpOnly`-Bypass-Cookie per HMAC-SHA-256 und ist zugleich das Wartungsseiten-Passwort | Serverumgebung/Vercel | Besitzer-/Ablauf-/Rotationstermine und Recovery-Drill fehlen; Wartungszugang ist auf 5 Versuche je IP und 15 Minuten rate-limitiert |
| `AZURE_OPENAI_API_KEY` | Serverseitiger AI-Provider | Serverumgebung/Azure | Zugriffs-/Rotationsbeleg und Provider-Key-Scope fehlen |
| Supabase JWT keys | JWT-Signatur und Alt-Key-Verifikation | Supabase Auth Control Plane | HS256-Alt-Key wird bis Ablauf alter Tokens akzeptiert; Zeitplan für Widerruf fehlt |
| Provider OAuth-/TLS-/Signing-Keys | Google, Microsoft, Supabase, Stripe und Mailtransport | Jeweilige Anbieter-Kontrollfläche | Vollständige Anbieterinventur, Rotationstermine und attestiere Nachweise fehlen |

## Betriebsregeln und offene Abnahme

- Schlüsselwerte werden weder in Git noch in Evidenzdateien geschrieben. Production-Secrets werden ausschließlich als Metadaten (`Name`, `Secret/Plain`, Zielumgebung) überprüft.
- Schlüsselwechsel dürfen keine gespeicherten OAuth-Credentials unlesbar machen. `INTEGRATIONS_ENCRYPTION_KEY` benötigt zuerst ein versioniertes Ciphertextformat, idempotente Re-Verschlüsselung, Backup-Kompatibilität und Wiederherstellungstest.
- Schlüssel für unterschiedliche Zwecke sollen getrennt und auf die notwendigen Laufzeitkomponenten beschränkt werden. Feedback-Signatur und Supabase-Service-Role sind im Code derzeit gekoppelt; der dedizierte OAuth-State-Key ist im Production-Projekt nicht provisioniert.
- Verantwortliche, Ablauf-/Rotationsintervalle, KMS/Provider-Rollen, Zugriffsaudit und Notfallverfahren pro Schlüssel sind noch nicht vollständig festgelegt. Eine den Lebenszyklus abdeckende NIST-SP-800-57-konforme Schlüsselrichtlinie und unabhängige Abnahme fehlen.

Dieses Inventar stützt V11.1.1–V11.6.1, ersetzt aber weder providerseitige Attestierungen noch Key-Rotation/Restore oder vollständige Laufzeit-/Dependency-Prüfung. Siehe auch [V11-Evidenz](./asvs-v11-cryptography-evidence.md), [Verschlüsselungsnachweis](./sensitive-data-encryption-evidence.md) und [Datenbankschlüssel-Verwaltung](./database-key-management-evidence.md).
