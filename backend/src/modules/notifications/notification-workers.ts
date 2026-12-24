import { env } from "../../app/config/env.js";
import { logger } from "../../shared/utils/logger.js";
import { processDeadlineReminders } from "./deadline-reminders.service.js";
import { processEmailDeliveries } from "./email-delivery.service.js";
import { closeDefaultEmailProvider } from "./email-provider.js";

export interface NotificationWorkersHandle {
  stop(): Promise<void>;
}

export function startNotificationWorkers(): NotificationWorkersHandle {
  const timers: NodeJS.Timeout[] = [];
  let stopped = false;
  let emailInFlight: Promise<void> | null = null;
  let remindersInFlight: Promise<void> | null = null;

  const runEmail = (): void => {
    if (stopped || emailInFlight) {
      return;
    }

    emailInFlight = (async () => {
      try {
        const result = await processEmailDeliveries();
        if (result.claimed > 0) {
          logger.info(result, "Processed notification emails");
        }
      } catch (err) {
        logger.error({ err }, "Email delivery worker failed");
      } finally {
        emailInFlight = null;
      }
    })();
  };

  const runReminders = (): void => {
    if (stopped || remindersInFlight) {
      return;
    }

    remindersInFlight = (async () => {
      try {
        const result = await processDeadlineReminders();
        if (result.notified > 0) {
          logger.info(result, "Generated deadline reminders");
        }
      } catch (err) {
        logger.error({ err }, "Deadline reminder worker failed");
      } finally {
        remindersInFlight = null;
      }
    })();
  };

  if (env.EMAIL_WORKER_ENABLED) {
    const timer = setInterval(
      runEmail,
      env.EMAIL_WORKER_INTERVAL_SECONDS * 1000,
    );
    timer.unref();
    timers.push(timer);
    runEmail();
  }

  if (env.DEADLINE_REMINDER_ENABLED) {
    const timer = setInterval(
      runReminders,
      env.DEADLINE_REMINDER_INTERVAL_SECONDS * 1000,
    );
    timer.unref();
    timers.push(timer);
    runReminders();
  }

  return {
    async stop(): Promise<void> {
      stopped = true;
      for (const timer of timers) {
        clearInterval(timer);
      }
      await Promise.allSettled(
        [emailInFlight, remindersInFlight].filter(
          (job): job is Promise<void> => job !== null,
        ),
      );
      closeDefaultEmailProvider();
    },
  };
}
