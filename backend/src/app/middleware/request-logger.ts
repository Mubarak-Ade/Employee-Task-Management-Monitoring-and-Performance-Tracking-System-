import { randomUUID } from "node:crypto";
import { pinoHttp } from "pino-http";
import { logger } from "../../shared/utils/logger.js";

export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const header = req.headers["x-request-id"];
    const supplied = Array.isArray(header) ? header[0] : header;
    const id = supplied && supplied.trim().length > 0 ? supplied : randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  autoLogging: {
    ignore: (req) => req.url === "/health",
  },
});
