import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app/app.js";
import { parseCorsOrigins } from "../../src/app/middleware/cors.js";
import { pool } from "../../src/db/index.js";

const app = createApp();

afterAll(async () => {
  await pool.end();
});

describe("parseCorsOrigins", () => {
  it("trims, normalizes trailing slashes, and removes duplicates", () => {
    expect(
      parseCorsOrigins(
        " https://app.example.com/ , https://admin.example.com,, https://app.example.com ",
      ),
    ).toEqual(["https://app.example.com", "https://admin.example.com"]);
    expect(parseCorsOrigins("")).toEqual([]);
  });
});

describe("credentialed CORS", () => {
  it("allows configured origins for credentialed preflight requests", async () => {
    const response = await request(app)
      .options("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "authorization,content-type");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe(
      "https://app.example.com",
    );
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers["access-control-allow-methods"]).toContain("POST");
    expect(response.headers["access-control-allow-headers"]).toContain(
      "Authorization",
    );
    expect(response.headers["access-control-allow-headers"]).toContain(
      "Content-Type",
    );
    expect(response.headers["access-control-expose-headers"]).toContain(
      "Content-Disposition",
    );
    expect(response.headers.vary).toContain("Origin");
  });

  it("adds CORS headers to actual requests from allowed origins", async () => {
    const response = await request(app)
      .get("/api/v1/does-not-exist")
      .set("Origin", "https://admin.example.com");

    expect(response.status).toBe(404);
    expect(response.headers["access-control-allow-origin"]).toBe(
      "https://admin.example.com",
    );
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("does not authorize origins that are not configured", async () => {
    const preflight = await request(app)
      .options("/api/v1/auth/login")
      .set("Origin", "https://evil.example.com")
      .set("Access-Control-Request-Method", "POST");

    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
    expect(preflight.headers["access-control-allow-credentials"]).toBeUndefined();

    const actual = await request(app)
      .get("/api/v1/does-not-exist")
      .set("Origin", "https://evil.example.com");

    expect(actual.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("does not add CORS headers to same-origin requests without an Origin header", async () => {
    const response = await request(app).get("/api/v1/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
