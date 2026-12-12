# CloseFlow Access Review Procedure

## Purpose and status

This procedure defines the recurring review for human and non-human access to CloseFlow and its production providers. It is an operating procedure; writing it does not prove that a review has been performed or that a provider account is configured correctly.

NIST SP 800-53 Rev. 5 AC-2 requires account reviews at an organization-defined frequency. NIST does not prescribe one universal interval; this project sets a **quarterly review, no more than 90 days apart**, because the service handles CRM/customer data and depends on several privileged cloud providers. Review after material access changes or incidents as described below. See the [NIST AC-2 control catalog](https://csrc.nist.gov/CSRC/media/Projects/risk-management/800-53%20Downloads/800-53r5/SP_800-53_v5_1-derived-OSCAL.pdf) and [NIST RMF FAQ](https://csrc.nist.gov/Projects/risk-management/faqs).

Until a company and security owner are formally appointed, the project owner is the accountable reviewer. A second person is not assumed to exist. When another administrator or security owner is appointed, assign an independent reviewer for privileged and emergency access at the next review.

## Scope

Review every system that can access production data, source, deployments, identity, billing, or security evidence:

- Supabase organization/project members, database roles, Auth administrators, service-role and other API keys, and MFA state.
- GitHub repository collaborators, organization/repository roles, deploy keys, fine-grained PATs, GitHub Apps, Actions secrets, and workflow permissions.
- Vercel team/project members, roles, deployment controls, integrations, access groups, and production environment access.
- Google and Microsoft/Azure identities, OAuth applications/scopes, API credentials, and data connectors used by CloseFlow.
- Resend and Stripe account members, API keys, webhook secrets, and production/test separation.
- Human operator accounts, emergency accounts, service accounts, CI identities, scheduled jobs, and external support access.

Do not copy passwords, private keys, recovery codes, full API tokens, customer data, or full credential-bearing exports into this repository.

## Review schedule and triggers

1. Perform a full review every quarter and complete the next review within 90 days of the previous completion date.
2. Perform a targeted review promptly after an administrator or employee joins, changes role, leaves, or loses business need; after a security incident or suspected credential exposure; after adding/removing a provider or integration; and after material changes to production, billing, deployment, or data access.
3. If the scheduled reviewer is unavailable, the project owner assigns a named substitute before the review date and records that assignment in the restricted evidence store.

## Review steps

1. Record the review date, reviewer, systems in scope, and last review reference.
2. Obtain current member/role lists and non-human credential inventories directly from each provider's access or security settings. Record the source page/API and capture date.
3. Compare each identity and grant against the approved operator list, job purpose, environment, and minimum required permissions. Confirm individual identity, active business need, MFA for privileged human accounts, owner, expiration/rotation requirements, and last-use information where the provider exposes it.
4. Identify shared, orphaned, over-privileged, unowned, expired, unknown, or unused accounts, keys, OAuth grants, and service identities. Record a finding and owner for each issue.
5. Remove or reduce unnecessary access through the provider's normal process. Record the change reference and verify the resulting access state. For uncertain ownership or scope, keep the access unchanged and raise a release blocker for owner resolution.
6. Check privileged and emergency access separately. Verify there is a tested recovery route and that emergency access is limited, protected by MFA, and documented without storing the secret itself.
7. Close with the number of systems and identities reviewed, unresolved findings, due dates, and a reviewer attestation that the inventory was compared and exceptions were recorded.

## Evidence and retention

Store detailed provider exports and screenshots in an access-restricted organizational evidence location. The project repository may contain only a dated summary: scope, reviewer role, evidence references, aggregate counts, decisions, findings, and remediation references. Never attach credentials or customer records. Retain the review summary and source evidence for at least 12 months, subject to the organization's approved retention policy and applicable privacy requirements.

## Review record template

```text
Review ID:
Completed date:
Reviewer / role:
Independent reviewer (if assigned):
Prior review ID / date:
Systems in scope:
Evidence location (restricted):
Human identities reviewed / exceptions:
Service identities and credentials reviewed / exceptions:
MFA and emergency-access findings:
Changes made and verification reference:
Open findings, owners, and due dates:
Next review due (within 90 days):
Attestation:
```

## First-review release gate

This procedure becomes operationally evidenced only after a dated first review covers all providers actually used for production, resolves or formally blocks on high-risk unknown access, and records the next due date. Until then, control 01.15 remains partial/open in the security register.
