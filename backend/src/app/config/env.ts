import "dotenv/config";
import { cleanEnv, port, str, url } from "envalid";

export const env = cleanEnv(process.env, {
  NODE_ENV: str({
    choices: ["development", "test", "production"],
    default: "development",
    desc: "Application environment",
  }),
  PORT: port({
    default: 4000,
    desc: "Port the API server listens on",
  }),
  DATABASE_URL: url({
    desc: "PostgreSQL connection string",
  }),
  LOG_LEVEL: str({
    choices: ["fatal", "error", "warn", "info", "debug", "trace", "silent"],
    default: "info",
    desc: "Minimum log level",
  }),
});
