// The review is read-only and intentionally restricted to local Supabase.
import { readFile } from "node:fs/promises";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1 for the local access review.");
}

const db = new pg.Client({
  host: "127.0.0.1",
  port: 54322,
  user: "postgres",
  password: "postgres",
  database: "postgres",
});
const sql = await readFile(new URL("./access-review.sql", import.meta.url), "utf8");
await db.connect();
try {
  await db.query("begin read only");
  const { rows } = await db.query(sql);
  console.log(JSON.stringify(rows[0], null, 2));
} finally {
  await db.query("rollback");
  await db.end();
}
