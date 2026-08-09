import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env and fill in your Postgres connection string, then run again."
  );
  process.exit(1);
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
