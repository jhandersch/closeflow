// Local-only regression check: the retired organization API must stay closed.
import assert from "node:assert/strict";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1; this test targets only Supabase on 127.0.0.1:54322.");
}

const client = new pg.Client({
  host: "127.0.0.1",
  port: 54322,
  user: "postgres",
  password: "postgres",
  database: "postgres",
});

const report = (passed, name) => {
  console.log(`${passed ? "PASS" : "FAIL"} ${name}`);
  assert.ok(passed, name);
};

try {
  await client.connect();
  const roles = ["anon", "authenticated"];
  const tables = [
    "organizations",
    "organization_members",
    "organization_invites",
    "organization_audit_events",
  ];
  const tablePrivileges = ["SELECT", "INSERT", "UPDATE", "DELETE"];

  for (const role of roles) {
    for (const table of tables) {
      for (const privilege of tablePrivileges) {
        const { rows } = await client.query(
          "select has_table_privilege($1, $2, $3) as allowed",
          [role, `public.${table}`, privilege],
        );
        report(
          rows[0].allowed === false,
          `${role} cannot ${privilege.toLowerCase()} legacy ${table}`,
        );
      }
    }
  }

  const functions = [
    ["is_organization_member", "uuid"],
    ["is_organization_manager", "uuid"],
    ["create_organization_invite", "uuid, text, text, integer"],
    ["accept_organization_invite", "uuid, text, text, text"],
  ];
  for (const role of roles) {
    for (const [name, signature] of functions) {
      const { rows } = await client.query(
        "select has_function_privilege($1, $2, 'EXECUTE') as allowed",
        [role, `public.${name}(${signature})`],
      );
      report(rows[0].allowed === false, `${role} cannot execute legacy ${name}`);
    }
  }
} finally {
  await client.end();
}

console.log("ALL PASS");
