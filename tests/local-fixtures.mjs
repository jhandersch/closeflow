// Local test setup uses PostgreSQL directly. The application service role remains restricted.
import pg from "pg";

const tables = new Set(["workspaces", "workspace_members", "profiles", "leads", "customers", "activities",
  "calendar_events", "lead_scores", "workspace_invites", "organizations", "organization_members",
  "organization_invites", "organization_audit_events", "subscriptions", "audit_logs"]);
const identifier = (value) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error("Invalid fixture identifier.");
  return `"${value}"`;
};

class FixtureQuery {
  constructor(table) {
    if (!tables.has(table)) throw new Error("Unknown local fixture table.");
    this.table = identifier(table);
    this.operation = "select";
    this.columns = "*";
    this.filters = [];
  }
  select(columns = "*") { this.columns = columns; this.returning = true; return this; }
  insert(rows) { this.operation = "insert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  upsert(rows) { this.operation = "upsert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  update(row) { this.operation = "update"; this.rows = [row]; return this; }
  delete() { this.operation = "delete"; return this; }
  eq(column, value) { this.filters.push([column, "=", value]); return this; }
  neq(column, value) { this.filters.push([column, "<>", value]); return this; }
  like(column, value) { this.filters.push([column, "like", value]); return this; }
  is(column, value) { this.filters.push([column, "is not distinct from", value]); return this; }
  contains(column, value) { this.filters.push([column, "@>", value]); return this; }
  in(column, value) { this.filters.push([column, "= any", value]); return this; }
  order(column, options = {}) { this.orderBy = [column, options.ascending !== false]; return this; }
  limit(count) { this.max = count; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
  async execute() {
    const values = [];
    const bind = (value) => { values.push(value); return `$${values.length}`; };
    const columns = this.columns === "*" ? "*" : this.columns.split(",").map(c => identifier(c.trim())).join(", ");
    const where = this.filters.length ? " where " + this.filters.map(([column, op, value]) => {
      const parameter = bind(value);
      return `${identifier(column)} ${op} ${op === "= any" ? `(${parameter})` : parameter}`;
    }).join(" and ") : "";
    let sql;
    if (this.operation === "select") {
      sql = `select ${columns} from ${this.table}${where}`;
      if (this.orderBy) sql += ` order by ${identifier(this.orderBy[0])} ${this.orderBy[1] ? "asc" : "desc"}`;
      if (this.max !== undefined) sql += ` limit ${bind(this.max)}`;
    } else if (this.operation === "delete") sql = `delete from ${this.table}${where}`;
    else if (this.operation === "update") {
      const assignments = Object.entries(this.rows[0]).map(([key, value]) => `${identifier(key)}=${bind(value)}`);
      sql = `update ${this.table} set ${assignments.join(", ")}${where}`;
    } else {
      const keys = Object.keys(this.rows[0]);
      const rows = this.rows.map(row => `(${keys.map(key => bind(row[key])).join(", ")})`);
      sql = `insert into ${this.table} (${keys.map(identifier).join(", ")}) values ${rows.join(", ")}`;
      if (this.operation === "upsert") {
        if (this.table !== '"workspace_members"') throw new Error("Unsupported fixture upsert.");
        sql += ' on conflict (workspace_id, user_id) do update set role=excluded.role';
      }
    }
    if (this.operation !== "select" && this.returning) sql += ` returning ${columns}`;
    const db = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
    try {
      await db.connect();
      const { rows } = await db.query(sql, values);
      if (this.mode && (rows.length > 1 || (this.mode === "single" && rows.length !== 1))) {
        return { data: null, error: new Error("Unexpected fixture row count.") };
      }
      return { data: this.mode ? rows[0] ?? null : rows, error: null };
    } catch (error) { return { data: null, error }; }
    finally { await db.end(); }
  }
}

export const localFixtures = { from: table => new FixtureQuery(table) };
