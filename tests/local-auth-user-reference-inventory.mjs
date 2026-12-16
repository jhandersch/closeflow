// Read-only inventory of local database foreign keys pointing at auth.users.
// Used to scope a possible auth-provider migration that changes user UUIDs.
import { Client } from "pg";

const databaseUrl = process.env.SUPABASE_DB_URL;
if (!databaseUrl) throw new Error("Missing SUPABASE_DB_URL for local inventory.");
if (!/^postgres(?:ql)?:\/\/(?:[^@/]+@)?(127\.0\.0\.1|localhost)(:\d+)?\//.test(databaseUrl)) {
  throw new Error("This read-only inventory is restricted to localhost Postgres.");
}

const client = new Client({ connectionString: databaseUrl });
try {
  await client.connect();
  const { rows } = await client.query(`
    SELECT
      source_ns.nspname AS source_schema,
      source_table.relname AS source_table,
      source_column.attname AS source_column,
      constraint_row.conname AS constraint_name,
      CASE constraint_row.confdeltype
        WHEN 'a' THEN 'NO ACTION'
        WHEN 'r' THEN 'RESTRICT'
        WHEN 'c' THEN 'CASCADE'
        WHEN 'n' THEN 'SET NULL'
        WHEN 'd' THEN 'SET DEFAULT'
      END AS on_delete
    FROM pg_constraint AS constraint_row
    JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
    JOIN pg_namespace AS source_ns ON source_ns.oid = source_table.relnamespace
    JOIN pg_class AS target_table ON target_table.oid = constraint_row.confrelid
    JOIN pg_namespace AS target_ns ON target_ns.oid = target_table.relnamespace
    JOIN pg_attribute AS source_column
      ON source_column.attrelid = source_table.oid
      AND source_column.attnum = constraint_row.conkey[1]
    WHERE constraint_row.contype = 'f'
      AND target_ns.nspname = 'auth'
      AND target_table.relname = 'users'
    ORDER BY source_ns.nspname, source_table.relname, source_column.attname
  `);

  console.log(`Found ${rows.length} local foreign-key constraints referencing auth.users:`);
  for (const row of rows) {
    console.log(
      `${row.source_schema}.${row.source_table}.${row.source_column} (${row.on_delete}; ${row.constraint_name})`
    );
  }

  const potentialRefs = await client.query(`
    SELECT
      c.table_schema,
      c.table_name,
      c.column_name,
      c.is_nullable,
      EXISTS (
        SELECT 1
        FROM pg_constraint AS fk
        JOIN pg_class AS target_table ON target_table.oid = fk.confrelid
        JOIN pg_namespace AS target_ns ON target_ns.oid = target_table.relnamespace
        JOIN pg_attribute AS source_column
          ON source_column.attrelid = fk.conrelid
          AND source_column.attnum = fk.conkey[1]
        JOIN pg_class AS source_table ON source_table.oid = fk.conrelid
        JOIN pg_namespace AS source_ns ON source_ns.oid = source_table.relnamespace
        WHERE fk.contype = 'f'
          AND source_ns.nspname = c.table_schema
          AND source_table.relname = c.table_name
          AND source_column.attname = c.column_name
          AND target_ns.nspname = 'auth'
          AND target_table.relname = 'users'
      ) AS has_auth_users_fk
    FROM information_schema.columns AS c
    WHERE c.table_schema = 'public'
      AND c.data_type = 'uuid'
      AND c.column_name ~ '(user|owner|_by|assigned_to|actor|member|author)'
    ORDER BY c.table_name, c.column_name
  `);
  const withoutFk = potentialRefs.rows.filter((row) => !row.has_auth_users_fk);
  console.log(`Potential public user/owner UUID columns without an auth.users FK: ${withoutFk.length}`);
  for (const row of withoutFk) {
    console.log(
      `${row.table_schema}.${row.table_name}.${row.column_name} (nullable=${row.is_nullable})`
    );
  }

  const { rows: uniqueIndexes } = await client.query(`
    SELECT schemaname, tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = ANY($1::text[])
      AND indexdef ILIKE '%UNIQUE%'
    ORDER BY tablename, indexname
  `, [[...new Set(rows.filter((row) => row.source_schema === "public").map((row) => row.source_table))]]);
  console.log(`Unique indexes on the ${new Set(rows.filter((row) => row.source_schema === "public").map((row) => row.source_table)).size} FK-related public tables:`);
  for (const index of uniqueIndexes) {
    console.log(`${index.tablename}.${index.indexname}: ${index.indexdef}`);
  }

  const relatedTables = [...new Set([
    ...rows.filter((row) => row.source_schema === "public").map((row) => row.source_table),
    ...potentialRefs.rows.map((row) => row.table_name),
  ])];
  const { rows: requiredColumns } = await client.query(`
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ANY($1::text[])
      AND is_nullable = 'NO'
      AND column_default IS NULL
      AND column_name <> 'id'
    ORDER BY table_name, ordinal_position
  `, [relatedTables]);
  console.log(`Required public columns without defaults across ${relatedTables.length} related tables:`);
  for (const column of requiredColumns) {
    console.log(`${column.table_name}.${column.column_name} (${column.data_type})`);
  }
  const { rows: checks } = await client.query(`
    SELECT table_name.relname AS table_name,
           constraint_row.conname AS constraint_name,
           pg_get_constraintdef(constraint_row.oid) AS definition
    FROM pg_constraint AS constraint_row
    JOIN pg_class AS table_name ON table_name.oid = constraint_row.conrelid
    JOIN pg_namespace AS table_ns ON table_ns.oid = table_name.relnamespace
    WHERE constraint_row.contype = 'c'
      AND table_ns.nspname = 'public'
      AND table_name.relname = ANY($1::text[])
    ORDER BY table_name.relname, constraint_row.conname
  `, [relatedTables]);
  console.log(`Check constraints on the ${relatedTables.length} related public tables:`);
  for (const check of checks) {
    console.log(`${check.table_name}.${check.constraint_name}: ${check.definition}`);
  }
} finally {
  await client.end();
}
