import { createApp } from "./app/app.js";
import { env } from "./app/config/env.js";
import { checkDatabaseConnection, closeDatabase } from "./db/index.js";
import { startNotificationWorkers } from "./modules/notifications/notification-workers.js";
import { logger } from "./shared/utils/logger.js";

const app = createApp();

export default app;

async function start() {
  try {
    await checkDatabaseConnection();
    logger.info("Database connection established");
  } catch (err) {
    logger.fatal({ err }, "Failed to connect to database");
    process.exit(1);
  }

  const workers =
    env.NODE_ENV === "test" ? null : startNotificationWorkers();
  const server = app.listen(env.PORT, "0.0.0.0", () => {
    logger.info(`API listening on http://0.0.0.0:${env.PORT}`);
  });

  const shutdown = (signal: NodeJS.Signals) => {
    logger.info({ signal }, "Shutting down");
    server.close(async (err) => {
      if (err) {
        logger.error({ err }, "Error closing HTTP server");
      }

      try {
        await workers?.stop();
      } catch (workerErr) {
        logger.error({ err: workerErr }, "Error stopping notification workers");
      }

      try {
        await closeDatabase();
      } catch (closeErr) {
        logger.error({ err: closeErr }, "Error closing database pool");
      }

      process.exit(err ? 1 : 0);
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

if (!process.env.VERCEL) {
  process.on("unhandledRejection", (reason) => {
    logger.error({ err: reason }, "Unhandled promise rejection");
  });

  process.on("uncaughtException", (err) => {
    logger.fatal({ err }, "Uncaught exception");
    process.exit(1);
  });

  void start();
}
