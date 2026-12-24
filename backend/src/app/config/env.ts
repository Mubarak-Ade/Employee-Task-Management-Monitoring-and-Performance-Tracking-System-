import "dotenv/config";
import {
  bool,
  cleanEnv,
  EnvError,
  makeValidator,
  port,
  str,
  url,
} from "envalid";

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

const timezone = makeValidator<string>((input) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: input }).format();
  } catch {
    throw new EnvError("Expected a valid IANA timezone");
  }
  return input;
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
    choices: ["local", "s3"],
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
  S3_ENDPOINT: str({
    default: "",
    desc: "S3-compatible endpoint URL",
  }),
  S3_REGION: str({
    default: "",
    desc: "S3 region",
  }),
  S3_BUCKET: str({
    default: "",
    desc: "S3 attachment bucket",
  }),
  S3_ACCESS_KEY_ID: str({
    default: "",
    desc: "S3 access key id",
  }),
  S3_SECRET_ACCESS_KEY: str({
    default: "",
    desc: "S3 secret access key",
  }),
  S3_SIGNED_URL_TTL_SECONDS: positiveInt({
    default: 300,
    desc: "Lifetime of S3 signed download URLs in seconds",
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

if (parsedEnv.STORAGE_DRIVER === "s3") {
  const missing = (
    [
      "S3_ENDPOINT",
      "S3_REGION",
      "S3_BUCKET",
      "S3_ACCESS_KEY_ID",
      "S3_SECRET_ACCESS_KEY",
    ] as const
  ).filter((key) => parsedEnv[key].trim().length === 0);

  if (missing.length > 0) {
    throw new Error(
      `STORAGE_DRIVER=s3 requires ${missing.join(", ")} to be configured`,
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
