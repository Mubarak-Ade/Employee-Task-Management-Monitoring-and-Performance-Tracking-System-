import { config as loadDotenv } from "dotenv";
import {
  bool,
  cleanEnv,
  EnvError,
  makeValidator,
  port,
  str,
  url,
} from "envalid";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

// Local workspace files are optional; deployed environments provide variables
// directly via process.env and take precedence because dotenv does not override.
for (const file of [
  resolve(projectRoot, ".env.local"),
  resolve(projectRoot, ".env"),
  resolve(projectRoot, "backend/.env.local"),
  resolve(projectRoot, "backend/.env"),
]) {
  loadDotenv({ path: file, quiet: true });
}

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

const optionalUrl = makeValidator<string>((input) => {
  if (input.trim().length === 0) {
    return "";
  }
  try {
    new URL(input);
  } catch {
    throw new EnvError("Expected a valid URL");
  }
  return input;
});

const timezone = makeValidator<string>((input) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: input }).format();
  } catch {
    throw new EnvError("Expected a valid IANA timezone");
  }
  return input;
});

const cookieSameSite = makeValidator<"lax" | "strict" | "none">((input) => {
  const normalized = input.trim().toLowerCase();
  if (normalized !== "lax" && normalized !== "strict" && normalized !== "none") {
    throw new EnvError('Expected one of "lax", "strict" or "none"');
  }
  return normalized;
});

const parsedEnv = cleanEnv(process.env, {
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
  DATABASE_URL_UNPOOLED: optionalUrl({
    default: "",
    desc: "Direct PostgreSQL connection string used for migrations; falls back to DATABASE_URL",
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
  REFRESH_TOKEN_COOKIE_SAMESITE: cookieSameSite({
    default: "lax",
    desc: "SameSite attribute for the refresh token cookie; use 'none' with HTTPS when the frontend and API are on different sites",
  }),
  CORS_ORIGINS: str({
    default: "",
    desc: "Comma-separated list of allowed frontend origins for credentialed cross-origin requests",
  }),
  APP_TIMEZONE: timezone({
    default: "UTC",
    desc: "IANA timezone used for report calendar dates",
  }),
  APP_PUBLIC_URL: url({
    default: "http://localhost:5173",
    desc: "Public frontend URL used to build account links",
  }),
  INVITATION_TTL_HOURS: positiveInt({
    default: 168,
    desc: "Invitation link lifetime in hours",
  }),
  PASSWORD_RESET_TTL_MINUTES: positiveInt({
    default: 60,
    desc: "Password reset link lifetime in minutes",
  }),
  STORAGE_DRIVER: str({
    choices: ["local", "cloudinary"],
    default: "local",
    desc: "Attachment storage driver",
  }),
  UPLOAD_DIR: str({
    default: ".uploads",
    desc: "Local attachment storage directory",
  }),
  UPLOAD_MAX_BYTES: positiveInt({
    default: 10 * 1024 * 1024,
    desc: "Maximum attachment upload size in bytes",
  }),
  UPLOAD_ALLOWED_MIME_TYPES: str({
    default:
      "application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    desc: "Comma-separated list of allowed attachment MIME types",
  }),
  CLOUDINARY_CLOUD_NAME: str({
    default: "",
    desc: "Cloudinary cloud name",
  }),
  CLOUDINARY_API_KEY: str({
    default: "",
    desc: "Cloudinary API key",
  }),
  CLOUDINARY_API_SECRET: str({
    default: "",
    desc: "Cloudinary API secret",
  }),
  CLOUDINARY_SIGNED_URL_TTL_SECONDS: positiveInt({
    default: 300,
    desc: "Lifetime of Cloudinary signed download URLs in seconds",
  }),
  MAIL_DRIVER: str({
    choices: ["log", "smtp"],
    default: "log",
    desc: "Email delivery driver",
  }),
  MAIL_FROM: str({
    default: "no-reply@etms.local",
    desc: "Default sender address for notification emails",
  }),
  SMTP_HOST: str({
    default: "",
    desc: "SMTP server hostname",
  }),
  SMTP_PORT: port({
    default: 587,
    desc: "SMTP server port",
  }),
  SMTP_SECURE: bool({
    default: false,
    desc: "Use implicit TLS for SMTP connections",
  }),
  SMTP_USER: str({
    default: "",
    desc: "SMTP authentication username",
  }),
  SMTP_PASSWORD: str({
    default: "",
    desc: "SMTP authentication password",
  }),
  EMAIL_WORKER_ENABLED: bool({
    default: true,
    desc: "Enable background email delivery processing",
  }),
  EMAIL_WORKER_INTERVAL_SECONDS: positiveInt({
    default: 30,
    desc: "Email worker polling interval in seconds",
  }),
  EMAIL_MAX_ATTEMPTS: positiveInt({
    default: 5,
    desc: "Maximum delivery attempts per notification email",
  }),
  EMAIL_CLAIM_LEASE_SECONDS: positiveInt({
    default: 300,
    desc: "Lease duration for claimed email deliveries",
  }),
  DEADLINE_REMINDER_ENABLED: bool({
    default: true,
    desc: "Enable background deadline reminder generation",
  }),
  DEADLINE_REMINDER_INTERVAL_SECONDS: positiveInt({
    default: 300,
    desc: "Deadline reminder scan interval in seconds",
  }),
  DEADLINE_REMINDER_HOURS_BEFORE: positiveInt({
    default: 24,
    desc: "Hours before the task deadline for the upcoming reminder",
  }),
});

if (parsedEnv.CORS_ORIGINS.trim().length > 0) {
  for (const entry of parsedEnv.CORS_ORIGINS.split(",")) {
    const origin = entry.trim().replace(/\/+$/, "");
    if (origin.length === 0) {
      continue;
    }

    if (origin === "*") {
      throw new Error(
        'CORS_ORIGINS must list explicit origins; wildcard "*" is not allowed with credentialed requests',
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(
        `CORS_ORIGINS entry "${entry.trim()}" must be a valid origin such as https://app.example.com`,
      );
    }

    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.origin !== origin
    ) {
      throw new Error(
        `CORS_ORIGINS entry "${entry.trim()}" must be an origin without a path, query or fragment`,
      );
    }
  }
}

if (parsedEnv.STORAGE_DRIVER === "cloudinary") {
  const missing = (
    [
      "CLOUDINARY_CLOUD_NAME",
      "CLOUDINARY_API_KEY",
      "CLOUDINARY_API_SECRET",
    ] as const
  ).filter((key) => parsedEnv[key].trim().length === 0);

  if (missing.length > 0) {
    throw new Error(
      `STORAGE_DRIVER=cloudinary requires ${missing.join(", ")} to be configured`,
    );
  }
}

if (parsedEnv.MAIL_DRIVER === "smtp") {
  if (parsedEnv.SMTP_HOST.trim().length === 0) {
    throw new Error("MAIL_DRIVER=smtp requires SMTP_HOST to be configured");
  }

  const hasUser = parsedEnv.SMTP_USER.trim().length > 0;
  const hasPassword = parsedEnv.SMTP_PASSWORD.trim().length > 0;
  if (hasUser !== hasPassword) {
    throw new Error(
      "SMTP_USER and SMTP_PASSWORD must either both be configured or both be empty",
    );
  }
}

export const env = parsedEnv;
