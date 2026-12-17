import "dotenv/config";
import { cleanEnv, EnvError, makeValidator, port, str, url } from "envalid";

const secret = (minLength: number) =>
  makeValidator<string>((input) => {
    if (input.length < minLength) {
      throw new EnvError(`Expected at least ${minLength} characters`);
    }
    return input;
  });

const positiveInt = makeValidator<number>((input) => {
  const value = Number(input);
  if (!Number.isInteger(value) || value <= 0) {
    throw new EnvError("Expected a positive integer");
  }
  return value;
});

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
  JWT_ACCESS_SECRET: secret(32)({
    desc: "Secret used to sign access tokens (minimum 32 characters)",
  }),
  ACCESS_TOKEN_TTL_SECONDS: positiveInt({
    default: 900,
    desc: "Access token lifetime in seconds",
  }),
  REFRESH_TOKEN_TTL_SECONDS: positiveInt({
    default: 7 * 24 * 60 * 60,
    desc: "Refresh token/session lifetime in seconds",
  }),
});
