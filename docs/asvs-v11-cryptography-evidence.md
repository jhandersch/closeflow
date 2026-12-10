# OWASP ASVS 5.0.0 V11 – Kryptografie

Stand: 2026-12-10. Prüfbasis ist das angeheftete OWASP-Release `v5.0.0_release`; alle 14 Anforderungen mit Mindestlevel 1 oder 2 sind einzeln bewertet. Originaltexte: [offizielle ASVS-Prüfliste V11](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json). Ergebnisse: 13 **Partial**, ein begründet **N/A**. Teilweise bedeutet: sichere konkrete Verwendung ist nachgewiesen, aber die Prüfung über Provider-, Runtime-, Lifecycle- oder Schlüsselzugriffsgrenzen fehlt.

## Befund

Der eigene Daten-Cipher ist AES-256-GCM mit 32-Byte-Key, frischer 12-Byte-IV und Authentifizierungstag. OAuth-State und Feedback-Links verwenden HMAC-SHA-256. MFA-Recovery-Hashes und bereits vorhandene Einladungshashes verwenden SHA-256. TOTP-Geheimnisse und Passwort-Hashes verwaltet Supabase Auth; CloseFlow liest oder protokolliert sie nicht. Supabase Production zeigt aktuellen ECC-P-256-JWT-Signing-Key und früheren HS256-Key, der noch für nicht abgelaufene Tokens zur Verifikation akzeptiert wird.

Die V11-Prüfung fand zwei kryptografische Zufallswerte unter 128 Bits: Einladungstoken und CSP-Nonce benutzten UUIDv4 mit nur 122 Zufallsbits. Einladungstoken verwenden nun `randomBytes(32)` (256 Bit); CSP-Nonces verwenden `crypto.getRandomValues()` mit 16 Bytes (128 Bit). Der übrige produktive `randomUUID()`-Einsatz in `src/` erzeugt Datenbank-/Workspace-IDs oder eine nicht autorisierende Usage-Idempotency-ID, keine Token-, Nonce- oder Authentifizierungsgeheimnisse. MFA-Recovery-Codes und OAuth-State verwenden schon jeweils mindestens 128 CSPRNG-Bits.

Ein vollständiges, dauerhaftes Inventar gab es bislang nicht. [`cryptographic-inventory.md`](./cryptographic-inventory.md) ergänzt die konkrete Kryptografie- und Schlüsselübersicht, ohne Schlüsselwerte aufzunehmen. Key-ID/Rotation/Restore, Produktionszugriffsaudit, Lifecycle-Richtlinie und Providerattestierungen bleiben offen.

## Einzelbewertungen

| ASVS-ID | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|
| V11.1.1 | Partial | Das Inventar dokumentiert Zweck und bekannte Grenzen. Eine formelle Key-Lifecycle-Policy nach NIST SP 800-57 mit Verantwortlichen, Rotation, Backup-/Recovery, erlaubten Komponenten und Oversharing-Grenzen fehlt. |
| V11.1.2 | Partial | [`cryptographic-inventory.md`](./cryptographic-inventory.md) erfasst App-Primitiven, Schlüsselklassen und Providergrenzen. Vollständige Vercel-/Supabase-/Google-/Azure-/Stripe-/Resend-Rollen, Zertifikate, algorithmische Parameter und regelmäßige Inventarprüfung/Attestierung stehen aus. |
| V11.2.1 | Partial | Für direkte App-Krypto wird Node `node:crypto`/Web Crypto genutzt; AES-GCM, HMAC, SHA-256 und konstante HMAC-Vergleiche sind getestet. Provider- und transitive Bibliotheksoperationen wurden nicht vollständig unabhängig auditiert. |
| V11.2.2 | Partial | OAuth-State kann einen separaten Key verwenden und es gibt dokumentierte Rotationsschritte. Der AES-Modus ist im Code fest gesetzt; ciphertext versioning, Key-ID, Re-Encryption, Rollback und `INTEGRATIONS_ENCRYPTION_KEY`-Rotation sind noch nicht umgesetzt und geübt. |
| V11.2.3 | Partial | Direkt gesetzte App-Primitive liegen über 128 Bit: AES-256, 256-Bit HMAC-Key/Output, SHA-256, 256-Bit Einladungsrandomness, 128-Bit OAuth-State-/CSP-/Recovery-Code-Randomness. Supabase ECC P-256 entspricht ca. 128-Bit Sicherheit; unbekannte Provider-Key-/Legacy-Key-Parameter sind nicht unabhängig belegt. |
| V11.3.1 | Partial | Im direkten App-Verschlüsselungspfad wurde kein ECB oder schwaches Padding gefunden; vollständige Crypto-/Dependency-/Provider-Suite bleibt unvollständig. |
| V11.3.2 | Partial | App-Geheimnisse nutzen AES-256-GCM; keine alternativen Modi im direkten App-Verschlüsselungspfad gefunden. Backup-/Datenbank-/Providerverfahren sind Managed-Service-Belege und noch nicht umfassend attestiert. |
| V11.3.3 | Partial | GCM authentifiziert die verschlüsselten Daten vor JSON-Rückgabe. Tests prüfen manipulierten Ciphertext und falschen Schlüssel. Vollständige Persistenz-, Backup-, Restore- und Fehlerpfadabnahme fehlt. |
| V11.4.1 | Partial | Produktiver App-Code verwendet SHA-256/HMAC-SHA-256; MD5 wurde in `src/` nicht gefunden. Providerinterne TOTP-Hashwahl und kryptografische Libraries/Builds sind nicht komplett verifiziert. |
| V11.4.2 | Partial | Supabase Auth speichert Passwörter mit bcrypt und Salt; es gibt keinen App-eigenen Passwort-Hash-/Vergleichspfad. Parameterreview und Abweichung vom ASVS-Argon2id-Ziel bleiben als Auth-Anbieterentscheidung offen (Kontrolle 01.03). |
| V11.4.3 | Partial | Integrity-/MAC-/Recovery-Hashpfade nutzen SHA-256 bzw. 256-Bit-HMAC; manipulierte Werte werden abgewiesen. Vollständige Provider- und Signaturinventur mit Rollen-/Output-Anforderungen fehlt. |
| V11.4.4 | N/A | Es werden keine Schlüssel aus Benutzerpasswörtern abgeleitet. Benutzerpasswort-Hashing ist Supabase Auth-verwaltet und fällt unter V11.4.2; App-Secrets stammen aus Secret Stores/Schlüsselmaterial, nicht aus Passphrasen. |
| V11.5.1 | Partial | OAuth-State, CSP-Nonce, Recovery-Code und Workspace-Einladung besitzen jetzt mindestens 128 CSPRNG-Bits. Regressionen prüfen OAuth-State-Entropie, dekodierte CSP-Nonce-Länge und Einladungs-Tokenquelle. Nicht sicherheitskritische zufällige UUIDs bleiben für IDs/Idempotency; vollständige Laufzeitprüfung aller externen Provider-Randomness fehlt. |
| V11.6.1 | Partial | Eigene App-Krypto erzeugt keine öffentlichen Signaturschlüssel. Supabase Production meldet ECC P-256 als aktuellen und HS256 als früheren JWT-Key. Google/Microsoft/TLS-/Stripe Public-Key-Algorithmen und Parameter bleiben providerseitige, nicht unabhängig attestierte Kontrollen. |

## Tests

- `node --experimental-strip-types tests/csp.test.mjs`: Nonce-Format und 16 Byte Entropie werden geprüft.
- `node tests/profile-onboarding-invite-abuse-contract.test.mjs`: OAuth-unabhängige Invite-Contracts prüfen außerdem 32 zufällige Bytes statt UUID.
- `node --experimental-strip-types tests/integrations.test.mjs`: AES-GCM-Tamper-/Key-Tests, HMAC-State/128-Bit-State, 8/8 bestanden.
- TypeScript, gezieltes ESLint und `git diff --check` müssen vor Commit erneut laufen.

Keine Schlüsselwerte wurden ausgelesen oder geändert. Keine Passwörter, OAuth-Credentials, Recovery-Codes oder echten Nutzer wurden für V11-Tests verwendet. Kryptografie-Vollprüfung und Service-/Provider-Key-Rotation bleiben Release-Restpunkte.
