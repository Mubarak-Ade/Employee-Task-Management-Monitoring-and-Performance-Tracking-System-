import { defineConfig } from "drizzle-kit";
import { env } from "./src/app/config/env.js";

export default defineConfig({
  schema: "./src/db/schema",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: env.DATABASE_URL_UNPOOLED || env.DATABASE_URL,
  },
  strict: true,
  verbose: true,
});
