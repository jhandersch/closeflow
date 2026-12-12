# CloseFlow Personnel and Access Offboarding Procedure

## Purpose and status

This procedure defines how CloseFlow access is removed when an employee, contractor, administrator, or service provider no longer needs it. It is an operating procedure, not evidence that a real offboarding or provider-wide session revocation has been performed. Until a company and security owner are formally appointed, the project owner coordinates the process.

NIST SP 800-53 Rev. 5 control PS-4 calls for disabling access within an organization-defined period and revoking authenticators/credentials. This project sets this operational target: for an involuntary or security-related departure, prepare revocation in advance and execute it at the effective departure time; for all other departures or role changes, complete removal of access no later than 15 minutes after the effective time. This is a project target, not a NIST-prescribed interval. If a provider is unavailable, immediately block access through every available upstream identity/session control, notify the accountable owner, document the affected systems, and retry until verified. A failed provider revocation is a security incident and blocks closure of the offboarding record.

Reference: [NIST SP 800-53 Rev. 5, PS-4 Personnel Termination](https://csrc.nist.gov/CSRC/media/Projects/risk-management/800-53%20Downloads/800-53r5/SP_800-53_v5_1-derived-OSCAL.pdf).

## Triggers and accountable roles

Start the workflow for termination, contract end, suspension, role change, loss of business need, suspected compromise, or a request to remove an external provider. The project owner is accountable for completion and evidence until another security owner is appointed. The requester and executor should be different people when staffing permits; where only one person exists, record that separation is unavailable and have the next appointed administrator review the evidence.

For planned departures, prepare the access inventory and provider actions before the effective time. Do not notify the departing person earlier than the approved communication plan. For suspected compromise or involuntary separation, treat the case as urgent and coordinate the exact effective timestamp with the authorized decision-maker.

## Revocation sequence

Record the effective timestamp in UTC and use one coordinated checklist across all systems. Revoke access in this order, without waiting for cleanup to finish before blocking identity:

1. Disable or suspend the person's primary identity and revoke active sessions, refresh tokens, recovery methods, and app passwords where the identity provider supports those actions. Verify the account cannot start a new session and that an already authenticated session is no longer accepted.
2. Remove workspace/project memberships and application roles in CloseFlow, Supabase, Vercel, GitHub, and every other provider in the current access-review inventory. Check organization, team, repository, project, database, support, and billing scopes separately.
3. Revoke personal access tokens, SSH/deploy keys, GitHub Apps, OAuth grants, connected Google/Microsoft accounts, CLI credentials, and recovery codes owned by the person. Rotate any shared credential the person could have read; do not copy secret values into the evidence record.
4. Review non-human identities, CI/CD secrets, scheduled jobs, service accounts, webhook secrets, and integration credentials the person created or administered. Transfer ownership to an approved named custodian or rotate/revoke them. Confirm production deployments and data access continue only through approved identities.
5. Recover company-managed devices, keys, badges, backup media, and records containing company information. Remove local/browser sessions and downloaded company data where management tooling permits; record any item that cannot be recovered and assess it as a security incident.
6. Preserve authorized work records and audit evidence under the retention policy. Transfer ownership of required business records; do not retain private material or unrelated personal data.

Removing a row from `workspace_members` is not proof of global Supabase Auth session invalidation or of revocation in other providers. The self-service `/api/profile/delete` route is for a user's own deletion, requires AAL2, and is not an administrator offboarding mechanism. Verify provider session and credential revocation independently. If the provider cannot show or enforce global revocation, record the limitation as an open finding and use the provider's documented account-disable or credential-rotation control.

## Verification and evidence

For every system in scope, capture the provider, identity/credential identifier (non-secret), action, executor, UTC completion time, result, and verification reference. Verify both that existing sessions stop working and that new sign-in/API access is denied where the provider allows safe verification. Do not test by using a real person's credentials. Use an isolated test identity for drills.

Store detailed provider evidence in the access-restricted evidence store defined by `access-review-procedure.md`. The repository record must contain no passwords, recovery codes, tokens, customer data, or sensitive HR details. Record only a case ID, event type, accountable role, UTC timestamps, systems covered, aggregate outcome, evidence reference, exceptions, and remediation owner/due date. Retain the restricted record according to the approved company retention policy.

If the 15-minute target is missed, a session remains valid, a credential cannot be identified, or company property/data cannot be recovered, notify the project owner immediately, preserve evidence, and follow `incident-plan.md`. Do not mark the case complete while a production access path remains unverified.

## Completion record template

```text
Case ID:
Trigger type (no sensitive HR detail):
Effective time (UTC):
Accountable owner / executor:
Primary identity disabled and sessions revoked (UTC / verification reference):
CloseFlow and workspace roles removed (UTC / verification reference):
Provider memberships removed (systems / UTC / references):
Tokens, OAuth grants, keys, and app passwords revoked or rotated:
Service/CI/integration ownership reviewed:
Devices, records, and company property recovered or exceptions:
Existing-session and new-session denial verified:
15-minute target met (yes/no):
Exceptions / incident reference / owner / due date:
Restricted evidence location:
Closure reviewer and date:
```

## Release evidence gate

Control 01.16 remains partial until the provider inventory is complete, the required provider-side revocation path is demonstrated with an isolated test identity, and a complete offboarding drill verifies existing sessions, new sign-ins, tokens, workspace access, and provider access are denied within the target. A document or successful self-service deletion test alone does not satisfy this gate.
