import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { test } from "node:test";
import { createInMemoryRateLimit } from "../src/middleware/rate-limit.middleware.js";

test("auth in-memory rate limit rejects excess requests", () => {
  const limiter = createInMemoryRateLimit(60_000, 2);
  const statuses: number[] = [];
  let nextCalls = 0;

  const req = {
    ip: "127.0.0.1",
    originalUrl: "/api/auth/login",
  } as Request;
  const res = {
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

  limiter(req, res, next);
  limiter(req, res, next);
  limiter(req, res, next);

  assert.equal(nextCalls, 2);
  assert.deepEqual(statuses, [429]);
});
