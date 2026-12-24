import { env } from "../../app/config/env.js";
import { logger } from "../../shared/utils/logger.js";
import {
  claimDueEmailDeliveries,
  markEmailDeliveryFailed,
  markEmailDeliverySent,
} from "./email-deliveries.repository.js";
import {
  getDefaultEmailProvider,
  type EmailProvider,
} from "./email-provider.js";

const RETRY_BASE_SECONDS = 60;
const RETRY_MAX_SECONDS = 60 * 60;
const ERROR_MAX_LENGTH = 2000;

export interface ProcessEmailDeliveriesOptions {
  now?: Date;
  provider?: EmailProvider;
  batchSize?: number;
  maxAttempts?: number;
  leaseSeconds?: number;
}

export interface ProcessEmailDeliveriesResult {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
}

export function computeRetryDelaySeconds(attempt: number): number {
  const exponent = Math.max(0, attempt - 1);
  return Math.min(RETRY_MAX_SECONDS, RETRY_BASE_SECONDS * 2 ** exponent);
}

export async function processEmailDeliveries(
  options: ProcessEmailDeliveriesOptions = {},
): Promise<ProcessEmailDeliveriesResult> {
  const now = options.now ?? new Date();
  const provider = options.provider ?? getDefaultEmailProvider();
  const batchSize = options.batchSize ?? 50;
  const maxAttempts = options.maxAttempts ?? env.EMAIL_MAX_ATTEMPTS;
  const leaseSeconds = options.leaseSeconds ?? env.EMAIL_CLAIM_LEASE_SECONDS;

  const claimed = await claimDueEmailDeliveries({
    limit: batchSize,
    now,
    leaseSeconds,
  });

  const result: ProcessEmailDeliveriesResult = {
    claimed: claimed.length,
    sent: 0,
    retried: 0,
    failed: 0,
  };

  for (const delivery of claimed) {
    try {
      const outcome = await provider.send({
        to: delivery.recipient,
        subject: delivery.subject,
        text: delivery.message,
      });
      await markEmailDeliverySent({
        id: delivery.id,
        providerReference: outcome.providerReference,
        now,
      });
      result.sent += 1;
    } catch (err) {
      const final = delivery.attempts >= maxAttempts;
      const rawMessage =
        err instanceof Error ? err.message : "Email delivery failed";
      const lastError = rawMessage.slice(0, ERROR_MAX_LENGTH);
      const nextAttemptAt = new Date(
        now.getTime() + computeRetryDelaySeconds(delivery.attempts) * 1000,
      );

      await markEmailDeliveryFailed({
        id: delivery.id,
        final,
        lastError,
        nextAttemptAt,
        now,
      });

      if (final) {
        result.failed += 1;
      } else {
        result.retried += 1;
      }

      logger.warn(
        {
          err,
          deliveryId: delivery.id,
          attempts: delivery.attempts,
          final,
        },
        "Email delivery attempt failed",
      );
    }
  }

  return result;
}
