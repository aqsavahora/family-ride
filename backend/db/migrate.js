// Applies db/schema.sql to whatever database DATABASE_URL points at.
// Safe to run more than once — every statement in schema.sql uses
// IF NOT EXISTS / exception-guarded CREATE TYPE.

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { pool } from "./pool.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const sql = readFileSync(join(__dirname, "schema.sql"), "utf8");
  console.log("Applying schema.sql...");
  await pool.query(sql);
  console.log("Done. Tables are ready.");
  await pool.end();
}

migrate().catch((err) => {
  console.error("Migration failed:", err.message);
  process.exit(1);
});
