# Statisches API-Routeninventar

Stand: 2026-12-05. Quelle: `src/app/api/**/route.ts`. Erfasst werden exportierte HTTP-Handler und syntaktische Auth-/Guard-Indikatoren. `test:api-auth-surface-contract` parst jetzt alle Route-Dateien mit dem TypeScript-AST, findet jeden exportierten HTTP-Handler methodengenau und verlangt pro Methode einen eigenen Auth-/Guard-Aufruf oder eine explizit dokumentierte öffentliche Schutzbedingung. Das ist ein statischer Codevertrag, keine Laufzeitabnahme: Marker können nur Teilpfade betreffen, und `Auth` beweist weder Objektberechtigung noch Mandantentrennung. Jede Methode muss zusätzlich gegen Datenzugriff, Rolle, Workspace und dynamische Negativfälle geprüft werden.

Gefunden: 76 Route-Dateien. Aktuelle Liste enthält Methoden aus exportierten GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS-Funktionsdeklarationen.

| Pfad | Methoden | Statische Indikatoren |
|---|---|---|
| `/api/activity-ai` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/activity` | GET, POST | User-Auth, Workspace |
| `/api/admin/overview` | GET | User-Auth, MFA-Guard |
| `/api/admin/users` | GET | User-Auth, MFA-Guard |
| `/api/ai-insight` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/ai/chat` | POST | User-Auth, Workspace |
| `/api/ai/email-generator` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/ai/email-rewrite` | POST | User-Auth |
| `/api/ai/lead-score` | POST | User-Auth, Workspace, AI-Auth/Workspace/Quota |
| `/api/ai/meeting-prep` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/audit-logs` | GET | User-Auth, Workspace |
| `/api/automations` | DELETE, GET, PATCH, POST | User-Auth, Workspace, MFA-Guard |
| `/api/billing` | GET | User-Auth, Workspace |
| `/api/calendar/events/restore` | POST | User-Auth, Workspace |
| `/api/calendar/events` | DELETE, GET, POST, PUT | User-Auth, Workspace |
| `/api/cron/alerts` | GET | Cron-Secret |
| `/api/cron/audit-log-retention` | GET | Cron-Secret |
| `/api/cron/automations` | GET | Cron-Secret |
| `/api/cron/notifications` | GET | Cron-Secret |
| `/api/customers/export` | GET | User-Auth, Workspace |
| `/api/customers/import` | POST | User-Auth, Workspace |
| `/api/dashboard/forecast` | GET | User-Auth, Workspace |
| `/api/demo/seed` | POST | User-Auth, Workspace |
| `/api/feedback` | GET, POST | User-Auth, Workspace, Feedback-HMAC |
| `/api/files` | DELETE, GET, POST | User-Auth, Workspace, Rate-Limit, Storage-RLS |
| `/api/follow-up-ai/forecast-ai` | POST | User-Auth |
| `/api/follow-up-ai` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/health` | GET | Cron-Secret |
| `/api/integrations/google/callback` | GET | User-Auth |
| `/api/integrations/google/import` | POST | User-Auth, Workspace |
| `/api/integrations/google` | DELETE, GET | User-Auth, Workspace |
| `/api/integrations` | GET | User-Auth |
| `/api/lead-memory-ai` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/leads/[id]/ai-analysis` | POST | User-Auth, Workspace, AI-Auth/Workspace/Quota |
| `/api/leads/[id]/email` | POST | User-Auth, Workspace |
| `/api/leads/[id]/follow-up-ai` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/leads/[id]/next-action` | POST | User-Auth, Workspace |
| `/api/leads/[id]/score` | POST | User-Auth, Workspace |
| `/api/leads/export` | GET | User-Auth, Workspace |
| `/api/leads/import` | POST | User-Auth, Workspace |
| `/api/leads` | DELETE, GET, PATCH, POST, PUT | User-Auth, Workspace |
| `/api/leads/search` | GET | User-Auth, Workspace |
| `/api/leads/trash` | DELETE | User-Auth, Workspace |
| `/api/me/permissions` | GET | User-Auth, Workspace |
| `/api/me/security-status` | GET | User-Auth, Rate-Limit, Self-Role, AAL/MFA-Status |
| `/api/monitoring/errors` | GET, POST | User-Auth, Workspace |
| `/api/notifications` | GET | User-Auth, Workspace |
| `/api/onboarding` | POST | User-Auth, Workspace |
| `/api/priority-ai` | POST | User-Auth, AI-Auth/Workspace/Quota |
| `/api/priority-analysis` | POST | AI-Auth/Workspace/Quota |
| `/api/profile/avatar` | PATCH | User-Auth |
| `/api/profile/delete` | POST | User-Auth, MFA-Guard |
| `/api/profile/preferences` | PATCH | User-Auth |
| `/api/profile` | GET, PATCH | User-Auth |
| `/api/revenue-forecast-ai` | POST | User-Auth |
| `/api/sales-copilot` | POST | User-Auth, Workspace |
| `/api/search` | GET | User-Auth, Workspace |
| `/api/security/recovery-codes/regenerate` | POST | User-Auth |
| `/api/security/recovery-codes/status` | GET | User-Auth |
| `/api/security/recovery-codes/verify` | POST | User-Auth |
| `/api/security/session-events` | POST | User-Auth, Rate-Limit, Event-Allowlist, Service-Role-Insert |
| `/api/security/mfa/recover` | POST | User-Auth, Rate-Limit, Recovery-Code, Service-Role, Factor-Reset |
| `/api/stripe/change-plan` | POST | User-Auth, Workspace, MFA-Guard |
| `/api/stripe/create-checkout` | POST | User-Auth, Workspace, MFA-Guard |
| `/api/stripe/create-portal` | POST | User-Auth, Workspace, MFA-Guard |
| `/api/stripe/webhook` | POST | Stripe-Signatur |
| `/api/usage` | GET | User-Auth |
| `/api/workspaces/create` | POST | User-Auth |
| `/api/workspaces/delete` | POST | User-Auth, MFA-Guard |
| `/api/workspaces/invite/accept` | POST | User-Auth |
| `/api/workspaces/invite/revoke` | POST | User-Auth, Workspace, MFA-Guard |
| `/api/workspaces/invite` | POST | User-Auth, Workspace, MFA-Guard |
| `/api/workspaces/members` | GET | User-Auth |
| `/api/workspaces/remove-member` | POST | User-Auth, Workspace, MFA-Guard |
| `/api/workspaces` | GET | User-Auth |
| `/api/workspaces/update-role` | POST | User-Auth, Workspace, MFA-Guard |

