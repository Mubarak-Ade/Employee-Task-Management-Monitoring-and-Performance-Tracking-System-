import cors, { type CorsOptions } from "cors";
import { env } from "../config/env.js";

export function parseCorsOrigins(raw = env.CORS_ORIGINS): string[] {
  const origins = raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);

  return [...new Set(origins)];
}

export function createCorsMiddleware(
  allowedOrigins = parseCorsOrigins(),
): ReturnType<typeof cors> {
  const allowed = new Set(allowedOrigins);

  const options: CorsOptions = {
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }

      callback(null, allowed.has(origin.replace(/\/+$/, "")));
    },
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Accept", "Authorization", "Content-Type", "X-Request-Id"],
    exposedHeaders: ["Content-Disposition", "X-Request-Id"],
    maxAge: 600,
    optionsSuccessStatus: 204,
  };

  return cors(options);
}
