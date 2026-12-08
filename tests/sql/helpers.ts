/**
 * SQL test helpers.
 * Connects to the local Postgres test database, applies migrations
 * and seed data once per test run, and provides utilities for
 * calling Postgres functions and setting the acting user.
 */
import postgres from "postgres";
import { readFileSync, readdirSync } from "fs";
import { join, resolve } from "path";

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres@localhost:54329/trove_test";

export function getSql() {
  return postgres(DB_URL, { max: 5, idle_timeout: 10 });
}

const ROOT = resolve(__dirname, "../..");

/** Run migrations + seed in order (idempotent — migrations use ON CONFLICT). */
export async function resetDb(sql: ReturnType<typeof getSql>) {
  // Drop and recreate the public schema to guarantee a clean state.
  await sql.unsafe(`
    DROP SCHEMA IF EXISTS public CASCADE;
    DROP SCHEMA IF EXISTS auth    CASCADE;
    CREATE SCHEMA public;
    CREATE SCHEMA auth;
    GRANT ALL ON SCHEMA public TO postgres;
    GRANT USAGE ON SCHEMA public TO PUBLIC;
  `);

  // Bootstrap (creates auth schema objects and roles).
  const bootstrap = readFileSync(
    join(ROOT, "tests/sql/_bootstrap.sql"),
    "utf8",
  );
  await sql.unsafe(bootstrap);

  // Migrations in order.
  const migDir = join(ROOT, "supabase/migrations");
  const files = readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    const sql_ = readFileSync(join(migDir, f), "utf8");
    await sql.unsafe(sql_);
  }

  // Seed data in order.
  const seedDir = join(ROOT, "supabase/seed");
  const seeds = readdirSync(seedDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const s of seeds) {
    const sql_ = readFileSync(join(seedDir, s), "utf8");
    await sql.unsafe(sql_);
  }
}

/** Simulate a user session by setting request.jwt.claim.sub. */
export async function asUser(
  sql: ReturnType<typeof getSql>,
  userId: string,
  fn: () => Promise<void>,
) {
  await sql.unsafe(
    `SET LOCAL "request.jwt.claim.sub" = '${userId}';`,
  );
  await fn();
  await sql.unsafe(`RESET "request.jwt.claim.sub";`);
}

/** Shorthand: call a void Postgres function and return its result. */
export async function callFn(
  sql: ReturnType<typeof getSql>,
  expr: string,
) {
  const rows = await sql.unsafe(`SELECT ${expr} AS result`);
  return (rows[0] as unknown as { result: unknown }).result;
}

// Fixed seed UUIDs (must match seed files).
export const SEED = {
  users: {
    superAdmin: "00000001-0000-4000-8000-000000000001",
    customer1:  "00000001-0000-4000-8000-000000000006",
    customer2:  "00000001-0000-4000-8000-000000000007",
    customer3:  "00000001-0000-4000-8000-000000000008",
  },
  campaigns: {
    draft:       "40000000-0000-4000-8000-000000000001",
    scheduled:   "40000000-0000-4000-8000-000000000002",
    open:        "40000000-0000-4000-8000-000000000003",  // 6 paid, min 10
    funded:      "40000000-0000-4000-8000-000000000004",  // 12 paid, min 10
    closed:      "40000000-0000-4000-8000-000000000005",
    inProduction:"40000000-0000-4000-8000-000000000006",
    failed:      "40000000-0000-4000-8000-000000000007",
    completed:   "40000000-0000-4000-8000-000000000008",
  },
  payments: {
    seed1: "50000000-0000-4000-8000-000000000001",
    seed2: "50000000-0000-4000-8000-000000000002",
  },
  orders: {
    customer1Open:      "60000000-0000-4000-8000-000000000001",
    customer2Funded:    "60000000-0000-4000-8000-000000000002",
    customer1Delivered: "60000000-0000-4000-8000-000000000003",
  },
  coupons: {
    welcome10: "70000000-0000-4000-8000-000000000001",
    flat50:    "70000000-0000-4000-8000-000000000002",
    expired:   "70000000-0000-4000-8000-000000000003",
    maxedOut:  "70000000-0000-4000-8000-000000000004",
  },
  variants: {
    teeMBlack:  "31000000-0000-4000-8000-000000000001",
    teeLBlack:  "31000000-0000-4000-8000-000000000002",
    powerbank10k: "31000000-0000-4000-8000-000000000008",
  },
};
