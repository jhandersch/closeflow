// Tests a synthetic user-ID data transfer in the local Supabase database.
// It does not test OAuth/Argon2id and does not touch production.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.SUPABASE_DB_URL;
for (const [name, value] of Object.entries({ url, anonKey, serviceRoleKey, databaseUrl })) {
  if (!value) throw new Error(`Missing required local test setting: ${name}`);
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  throw new Error("This proof is restricted to localhost Supabase.");
}
if (!/^postgres(?:ql)?:\/\/(?:[^@/]+@)?(127\.0\.0\.1|localhost)(:\d+)?\//.test(databaseUrl)) {
  throw new Error("This proof is restricted to localhost Postgres.");
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const database = new Client({ connectionString: databaseUrl });
const suffix = randomUUID();
const oldEmail = `auth-transfer-old-${suffix}@example.invalid`;
const newEmail = `auth-transfer-new-${suffix}@example.invalid`;
const password = `Cf-${randomBytes(32).toString("base64url")}!`;
let oldUserId;
let newUserId;
let workspaceId;
let organizationId;
let transactionOpen = false;
let oldUserDeleted = false;
let databaseConnected = false;

const mustSucceed = (result, label) => {
  if (result.error || !result.data.user) throw new Error(`Could not create synthetic ${label}.`);
  return result.data.user.id;
};

try {
  oldUserId = mustSucceed(
    await admin.auth.admin.createUser({ email: oldEmail, password, email_confirm: true }),
    "old Auth user"
  );
  newUserId = mustSucceed(
    await admin.auth.admin.createUser({
      email: newEmail,
      password: `Cf-${randomBytes(32).toString("base64url")}!`,
      email_confirm: true,
    }),
    "replacement Auth user"
  );

  await database.connect();
  databaseConnected = true;
  await database.query("BEGIN");
  transactionOpen = true;

  const workspace = await database.query(
    `INSERT INTO public.workspaces (name, slug, owner_id)
     VALUES ($1, $2, $3::uuid) RETURNING id`,
    [`Synthetic transfer ${suffix}`, `transfer-${suffix}`, oldUserId]
  );
  workspaceId = workspace.rows[0].id;

  const organization = await database.query(
    `INSERT INTO public.organizations (name, slug, owner_user_id)
     VALUES ($1, $2, $3::uuid) RETURNING id`,
    [`Synthetic transfer ${suffix}`, `org-transfer-${suffix}`, oldUserId]
  );
  organizationId = organization.rows[0].id;

  const lead = await database.query(
    `INSERT INTO public.leads (workspace_id, user_id, name, owner_id, created_by)
     VALUES ($1::uuid, $2::uuid, $3, $2::uuid, $2::uuid) RETURNING id`,
    [workspaceId, oldUserId, `Synthetic lead ${suffix}`]
  );
  const leadId = lead.rows[0].id;
  const team = await database.query(
    `INSERT INTO public.teams (workspace_id, name) VALUES ($1::uuid, $2) RETURNING id`,
    [workspaceId, `Synthetic team ${suffix}`]
  );
  const teamId = team.rows[0].id;

  const inserts = [
    ["public.profiles", `INSERT INTO public.profiles (id, full_name, company_name, language) VALUES ($1::uuid, $2, $3, 'de')`, [oldUserId, "Old profile", "Synthetic Co"]],
    ["public.profiles", `INSERT INTO public.profiles (id, full_name, company_name, language) VALUES ($1::uuid, 'OAuth default', '', 'de')`, [newUserId]],
    ["public.workspace_members", `INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES ($1::uuid, $2::uuid, 'owner')`, [workspaceId, oldUserId]],
    ["public.ai_conversations", `INSERT INTO public.ai_conversations (workspace_id, user_id) VALUES ($1::uuid, $2::uuid)`, [workspaceId, oldUserId]],
    ["public.audit_logs", `INSERT INTO public.audit_logs (workspace_id, event_type, actor_user_id) VALUES ($1::uuid, 'synthetic_transfer', $2::uuid)`, [workspaceId, oldUserId]],
    ["public.calendar_events", `INSERT INTO public.calendar_events (workspace_id, user_id, title, scheduled_at) VALUES ($1::uuid, $2::uuid, 'Synthetic event', now())`, [workspaceId, oldUserId]],
    ["public.activities", `INSERT INTO public.activities (workspace_id, user_id, action) VALUES ($1::uuid, $2::uuid, 'synthetic_transfer')`, [workspaceId, oldUserId]],
    ["public.notifications", `INSERT INTO public.notifications (workspace_id, user_id, type, title) VALUES ($1::uuid, $2::uuid, 'synthetic_transfer', 'Synthetic notification')`, [workspaceId, oldUserId]],
    ["public.platform_admins", `INSERT INTO public.platform_admins (user_id) VALUES ($1::uuid)`, [oldUserId]],
    ["public.security_events", `INSERT INTO public.security_events (event_type, actor_user_id) VALUES ('mfa.recovery.started', $1::uuid)`, [oldUserId]],
    ["public.tasks", `INSERT INTO public.tasks (workspace_id, lead_id, user_id, title, assigned_to, created_by) VALUES ($1::uuid, $2::uuid, $3::uuid, 'Synthetic task', $3::uuid, $3::uuid)`, [workspaceId, leadId, oldUserId]],
    ["public.team_members", `INSERT INTO public.team_members (team_id, user_id) VALUES ($1::uuid, $2::uuid)`, [teamId, oldUserId]],
    ["public.user_integrations", `INSERT INTO public.user_integrations (user_id, provider, encrypted_credentials) VALUES ($1::uuid, 'google', 'synthetic-only')`, [oldUserId]],
    ["public.mfa_recovery_codes", `INSERT INTO public.mfa_recovery_codes (user_id, code_hash) VALUES ($1::uuid, 'synthetic-hash')`, [oldUserId]],
    ["public.organization_members", `INSERT INTO public.organization_members (organization_id, member_user_id, member_email, role) VALUES ($1::uuid, $2::uuid, $3, 'Viewer')`, [organizationId, oldUserId, oldEmail]],
    ["public.organization_invites", `INSERT INTO public.organization_invites (organization_id, email, role, invited_by) VALUES ($1::uuid, $2, 'Viewer', $3::uuid)`, [organizationId, `invite-${suffix}@example.invalid`, oldUserId]],
    ["public.organization_audit_events", `INSERT INTO public.organization_audit_events (organization_id, actor_user_id, event_type) VALUES ($1::uuid, $2::uuid, 'invite_created')`, [organizationId, oldUserId]],
  ];
  for (const [label, sql, values] of inserts) {
    try {
      await database.query(sql, values);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : "unknown";
      const constraint = error && typeof error === "object" && "constraint" in error ? error.constraint : "unknown";
      throw new Error(`Could not seed ${label} (database code=${code}, constraint=${constraint}).`);
    }
  }

  // Simulate profile upsert performed by the OAuth callback, while keeping
  // the existing profile's user-controlled values.
  await database.query(
    `UPDATE public.profiles AS replacement
       SET full_name = old.full_name,
           company_name = old.company_name,
           language = old.language,
           phone = old.phone,
           timezone = old.timezone,
           job_title = old.job_title,
           signature = old.signature,
           notification_preferences = old.notification_preferences,
           avatar_url = old.avatar_url
      FROM public.profiles AS old
     WHERE replacement.id = $1::uuid AND old.id = $2::uuid`,
    [newUserId, oldUserId]
  );
  await database.query("DELETE FROM public.profiles WHERE id = $1::uuid", [oldUserId]);

  const transfers = [
    ["activities", "user_id"],
    ["ai_conversations", "user_id"],
    ["audit_logs", "actor_user_id"],
    ["calendar_events", "user_id"],
    ["leads", "user_id"],
    ["leads", "owner_id"],
    ["leads", "created_by"],
    ["notifications", "user_id"],
    ["platform_admins", "user_id"],
    ["security_events", "actor_user_id"],
    ["tasks", "user_id"],
    ["tasks", "assigned_to"],
    ["tasks", "created_by"],
    ["team_members", "user_id"],
    ["user_integrations", "user_id"],
    ["workspace_members", "user_id"],
    ["workspaces", "owner_id"],
    ["organization_members", "member_user_id"],
    ["organization_invites", "invited_by"],
    ["organization_audit_events", "actor_user_id"],
    ["organizations", "owner_user_id"],
  ];
  for (const [table, column] of transfers) {
    await database.query(
      `UPDATE public.${table} SET ${column} = $1::uuid WHERE ${column} = $2::uuid`,
      [newUserId, oldUserId]
    );
  }
  for (const [table, column] of transfers) {
    const remainingOld = await database.query(
      `SELECT count(*) AS count FROM public.${table} WHERE ${column} = $1::uuid`,
      [oldUserId]
    );
    const movedRows = await database.query(
      `SELECT count(*) AS count FROM public.${table} WHERE ${column} = $1::uuid`,
      [newUserId]
    );
    assert.equal(Number(remainingOld.rows[0].count), 0, `Old UUID remains in ${table}.${column}.`);
    assert.ok(Number(movedRows.rows[0].count) >= 1, `No synthetic row moved in ${table}.${column}.`);
  }

  const remaining = await database.query(
    `SELECT
       (SELECT count(*) FROM public.profiles WHERE id = $1::uuid) AS old_profile,
       (SELECT count(*) FROM public.mfa_recovery_codes WHERE user_id = $1::uuid) AS old_recovery_codes,
       (SELECT count(*) FROM public.profiles WHERE id = $2::uuid AND full_name = 'Old profile') AS merged_profile`,
    [oldUserId, newUserId]
  );
  assert.equal(Number(remaining.rows[0].old_profile), 0);
  assert.equal(Number(remaining.rows[0].old_recovery_codes), 1, "Recovery codes remain tied to old factor and must be invalidated on old-user deletion.");
  assert.equal(Number(remaining.rows[0].merged_profile), 1, "Existing profile data was not merged onto replacement user.");

  await database.query("COMMIT");
  transactionOpen = false;

  const deletedOld = await admin.auth.admin.deleteUser(oldUserId);
  if (deletedOld.error) throw new Error("Could not delete the synthetic old Auth user.");
  oldUserDeleted = true;

  const afterDelete = await database.query(
    `SELECT
       (SELECT count(*) FROM public.mfa_recovery_codes WHERE user_id = $2::uuid) AS old_recovery_codes,
       (SELECT count(*) FROM public.profiles WHERE id = $1::uuid) AS replacement_profile`,
    [newUserId, oldUserId]
  );
  assert.equal(Number(afterDelete.rows[0].old_recovery_codes), 0);
  assert.equal(Number(afterDelete.rows[0].replacement_profile), 1);

  for (const [table, column] of transfers) {
    const survivingRows = await database.query(
      `SELECT count(*) AS count FROM public.${table} WHERE ${column} = $1::uuid`,
      [newUserId]
    );
    assert.ok(
      Number(survivingRows.rows[0].count) >= 1,
      `Transferred row did not survive old Auth user deletion: ${table}.${column}.`
    );
  }

  console.log(
    "PASS: synthetic app references survived old-user deletion; profile values moved to the replacement ID; old recovery codes were invalidated. OAuth and Argon2id remain untested."
  );
} finally {
  if (transactionOpen) await database.query("ROLLBACK").catch(() => {});
  if (databaseConnected) {
    if (workspaceId) await database.query("DELETE FROM public.workspaces WHERE id = $1::uuid", [workspaceId]).catch(() => {});
    if (organizationId) await database.query("DELETE FROM public.organizations WHERE id = $1::uuid", [organizationId]).catch(() => {});
    if (workspaceId && organizationId) {
      const cleanup = await database.query(
        `SELECT
           (SELECT count(*) FROM public.workspaces WHERE id = $1::uuid) AS workspace_count,
           (SELECT count(*) FROM public.organizations WHERE id = $2::uuid) AS organization_count`,
        [workspaceId, organizationId]
      );
      assert.equal(Number(cleanup.rows[0].workspace_count), 0);
      assert.equal(Number(cleanup.rows[0].organization_count), 0);
    }
    await database.end().catch(() => {});
  }
  if (!oldUserDeleted && oldUserId) {
    await admin.auth.admin.deleteUser(oldUserId).catch(() => {});
  }
  if (newUserId) {
    await admin.auth.admin.deleteUser(newUserId).catch(() => {});
  }
}
