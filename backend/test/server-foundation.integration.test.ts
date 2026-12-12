import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

process.env.NODE_ENV = "test";

test("foundation health, request context and 404 responses", async () => {
  const [{ app }] = await Promise.all([import("../src/server.js")]);
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.ok((health.headers.get("x-request-id") ?? "").length > 0);
    const healthBody = await health.json() as {
      success: boolean;
      data: { status: string };
    };
    assert.equal(healthBody.success, true);
    assert.equal(healthBody.data.status, "ok");

    const withRequestId = await fetch(`${baseUrl}/api/health`, {
      headers: { "x-request-id": "foundation-test-request" },
    });
    assert.equal(
      withRequestId.headers.get("x-request-id"),
      "foundation-test-request",
    );

    const missing = await fetch(`${baseUrl}/api/not-a-real-route`);
    assert.equal(missing.status, 404);
    const missingBody = await missing.json() as {
      success: boolean;
      code: string;
    };
    assert.equal(missingBody.success, false);
    assert.equal(missingBody.code, "ROUTE_NOT_FOUND");
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
