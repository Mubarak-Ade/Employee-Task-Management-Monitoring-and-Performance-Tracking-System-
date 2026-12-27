import dotenv from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

dotenv.config({ path: ".env", quiet: true });

const baseUrl = process.env.DATABASE_URL;
if (!baseUrl) {
  throw new Error("DATABASE_URL is required to run tests");
}

const testUrl = new URL(baseUrl);
testUrl.pathname = `${testUrl.pathname.replace(/\/$/, "")}_test`;

process.env.DATABASE_URL = testUrl.toString();
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.JWT_ACCESS_SECRET =
  "test-access-secret-that-is-at-least-32-characters-long";
process.env.ACCESS_TOKEN_TTL_SECONDS = "900";
process.env.REFRESH_TOKEN_TTL_SECONDS = "3600";
process.env.REFRESH_TOKEN_COOKIE_SAMESITE = "lax";
process.env.CORS_ORIGINS =
  "https://app.example.com,https://admin.example.com";
process.env.APP_TIMEZONE = "UTC";
process.env.STORAGE_DRIVER = "local";
process.env.UPLOAD_DIR = ".uploads-test";

const pool = new Pool({ connectionString: testUrl.toString() });

try {
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
} finally {
  await pool.end();
}
