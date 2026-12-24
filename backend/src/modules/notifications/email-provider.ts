import { randomUUID } from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../../app/config/env.js";
import { logger } from "../../shared/utils/logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSendResult {
  providerReference: string | null;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<EmailSendResult>;
  close?(): void;
}

export class LogEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    const providerReference = `log:${randomUUID()}`;
    logger.info(
      {
        recipient: message.to,
        subject: message.subject,
        providerReference,
      },
      "Email delivered via log driver",
    );
    return { providerReference };
  }
}

export class SmtpEmailProvider implements EmailProvider {
  private readonly transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth:
        env.SMTP_USER.length > 0
          ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
          : undefined,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.transporter.sendMail({
      from: env.MAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
    return { providerReference: info.messageId ?? null };
  }

  close(): void {
    this.transporter.close();
  }
}

export function createEmailProvider(): EmailProvider {
  if (env.MAIL_DRIVER === "smtp") {
    return new SmtpEmailProvider();
  }
  return new LogEmailProvider();
}

let defaultProvider: EmailProvider | null = null;

export function getDefaultEmailProvider(): EmailProvider {
  if (!defaultProvider) {
    defaultProvider = createEmailProvider();
  }
  return defaultProvider;
}

export function closeDefaultEmailProvider(): void {
  defaultProvider?.close?.();
  defaultProvider = null;
}
