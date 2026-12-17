import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { pool } from "../../src/db/index.js";

const app = createApp();

afterAll(async () => {
  await pool.end();
});

describe("API response envelope", () => {
  it("wraps success payloads with data and request metadata", async () => {
    const response = await request(app)
      .get("/health")
      .set("x-request-id", "req-health-1");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toBe("req-health-1");
    expect(response.body).toEqual({
      success: true,
      data: { status: "ok", database: "connected" },
      meta: { requestId: "req-health-1" },
    });
  });

  it("wraps validation errors with success false and error details", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("x-request-id", "req-error-1")
      .send({ email: "not-an-email", password: "" });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Invalid request body",
    });
    expect(Array.isArray(response.body.error.details)).toBe(true);
    expect(response.body.meta).toEqual({ requestId: "req-error-1" });
  });

  it("wraps not-found errors and includes a generated request id", async () => {
    const response = await request(app).get("/api/v1/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toMatchObject({
      code: "NOT_FOUND",
      message: "Route GET /api/v1/does-not-exist not found",
    });
    expect(response.body.meta.requestId).toEqual(expect.any(String));
  });
});
