import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { test } from "node:test";

test("rate limit normalizes query strings and rejects excess requests", async () => {
  process.env.NODE_ENV = "test";
  const { createRateLimit } = await import("../src/middleware/rate-limit.middleware.js");
  const limiter = createRateLimit(60_000, 2);
  const statuses: number[] = [];
  let nextCalls = 0;

  const req = {
    ip: "127.0.0.1",
    method: "POST",
    baseUrl: "/api/auth",
    path: "/login",
    originalUrl: "/api/auth/login?attempt=1",
  } as Request;
  const res = {
    setHeader() {
      return this;
    },
    status(code: number) {
      statuses.push(code);
      return this;
    },
    json() {
      return this;
    },
  } as unknown as Response;
  const next: NextFunction = () => {
    nextCalls += 1;
  };

  await limiter(req, res, next);
  await limiter({
    ...req,
    originalUrl: "/api/auth/login?attempt=2",
  } as Request, res, next);
  await limiter(req, res, next);

  assert.equal(nextCalls, 2);
  assert.deepEqual(statuses, [429]);
});
