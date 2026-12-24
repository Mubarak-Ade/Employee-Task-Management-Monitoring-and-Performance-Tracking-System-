import { env } from "../../app/config/env.js";

function buildPublicUrl(pathAndQuery: string): string {
  const base = env.APP_PUBLIC_URL.replace(/\/+$/, "");
  return `${base}${pathAndQuery}`;
}

export function buildActivationUrl(token: string): string {
  return buildPublicUrl(`/activation?token=${encodeURIComponent(token)}`);
}

export function buildPasswordResetUrl(token: string): string {
  return buildPublicUrl(`/reset-password?token=${encodeURIComponent(token)}`);
}

function formatExpiry(expiresAt: Date): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: env.APP_TIMEZONE,
  }).format(expiresAt);

  return `${formatted} (${env.APP_TIMEZONE})`;
}

export interface AccountEmailContent {
  subject: string;
  message: string;
}

export function buildInvitationEmail(input: {
  firstName: string;
  activationUrl: string;
  expiresAt: Date;
}): AccountEmailContent {
  return {
    subject: "Activate your empts account",
    message: [
      `Hi ${input.firstName},`,
      "",
      "You have been invited to join empts. Set your password to activate your account:",
      input.activationUrl,
      "",
      `This link expires on ${formatExpiry(input.expiresAt)} and can only be used once.`,
      "",
      "If you were not expecting this invitation, you can ignore this email.",
    ].join("\n"),
  };
}

export function buildPasswordResetEmail(input: {
  firstName: string;
  resetUrl: string;
  expiresAt: Date;
}): AccountEmailContent {
  return {
    subject: "Reset your empts password",
    message: [
      `Hi ${input.firstName},`,
      "",
      "We received a request to reset your empts password. Use the link below to choose a new password:",
      input.resetUrl,
      "",
      `This link expires on ${formatExpiry(input.expiresAt)} and can only be used once.`,
      "",
      "If you did not request a password reset, you can ignore this email. Your password will not change.",
    ].join("\n"),
  };
}
