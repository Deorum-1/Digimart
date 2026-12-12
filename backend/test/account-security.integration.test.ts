import "dotenv/config";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { test } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL must point to the dedicated local test database");
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = "test";

test("account refresh, logout, verification and password reset lifecycle", async () => {
  const [{ db }, { default: authRoutes }, { default: supportRoutes }, { default: procurementRoutes }] = await Promise.all([
    import("../src/prisma/db.js"),
    import("../src/routes/auth.routes.js"),
    import("../src/routes/support.routes.js"),
    import("../src/routes/procurement.routes.js"),
  ]);

  const suffix = randomUUID();
  const email = `account-${suffix}@example.test`;
  const password = "A-strong-test-password";
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await db.orm.public.User.create({
    email,
    passwordHash,
    firstName: "Account",
    lastName: "Security",
  });

  let server: ReturnType<typeof createServer> | undefined;
  try {
    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    app.use("/api/support", supportRoutes);
    app.use("/api/procurement", procurementRoutes);
    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}/api/auth`;

    const login = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    const loginBody = await login.json() as {
      data: { token: string; refreshToken: string };
    };
    assert.ok(loginBody.data.token);
    assert.ok(loginBody.data.refreshToken);

    const businessCreate = await fetch(
      `http://127.0.0.1:${address.port}/api/procurement/businesses`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          legalName: `Integration Business ${suffix}`,
          email: `business-${suffix}@example.test`,
          industry: "Technology",
        }),
      },
    );
    assert.equal(businessCreate.status, 201);
    const businessBody = await businessCreate.json() as {
      data: { id: string };
    };

    const rfqCreate = await fetch(
      `http://127.0.0.1:${address.port}/api/procurement/rfqs`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          businessId: businessBody.data.id,
          title: "Enterprise network equipment",
          items: [{
            name: "Managed switch",
            quantity: 10,
            specification: "24-port",
          }],
        }),
      },
    );
    assert.equal(rfqCreate.status, 201);

    const supportCreate = await fetch(
      `http://127.0.0.1:${address.port}/api/support`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          category: "ORDER",
          subject: "Integration support request",
          description: "Test ticket for account security suite",
          priority: "MEDIUM",
        }),
      },
    );
    assert.equal(supportCreate.status, 201);

    const refresh = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: loginBody.data.refreshToken }),
    });
    assert.equal(refresh.status, 200);
    const refreshBody = await refresh.json() as {
      data: { token: string; refreshToken: string };
    };
    assert.notEqual(refreshBody.data.refreshToken, loginBody.data.refreshToken);

    const repeatedRefresh = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: loginBody.data.refreshToken }),
    });
    assert.equal(repeatedRefresh.status, 401);

    const verifyToken = randomUUID();
    await db.orm.public.AccountToken.create({
      userId: user.id,
      type: "EMAIL_VERIFY",
      tokenHash: createHash("sha256").update(verifyToken).digest("hex"),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    const verifyEmail = await fetch(`${baseUrl}/email-verification/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: verifyToken }),
    });
    assert.equal(verifyEmail.status, 200);
    const verifiedUser = await db.orm.public.User
      .where({ id: user.id })
      .first();
    assert.ok(verifiedUser?.emailVerifiedAt);

    const forgot = await fetch(`${baseUrl}/forgot-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    assert.equal(forgot.status, 200);

    const resetToken = randomUUID();
    await db.orm.public.AccountToken.create({
      userId: user.id,
      type: "PASSWORD_RESET",
      tokenHash: createHash("sha256").update(resetToken).digest("hex"),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    const resetPassword = await fetch(`${baseUrl}/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token: resetToken,
        newPassword: "Another-strong-test-password",
      }),
    });
    assert.equal(resetPassword.status, 200);

    const logout = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${refreshBody.data.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ refreshToken: refreshBody.data.refreshToken }),
    });
    assert.equal(logout.status, 200);

    const resetLogin = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "Another-strong-test-password" }),
    });
    assert.equal(resetLogin.status, 200);
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((error) => error ? reject(error) : resolve());
      });
    }

    const sessions = await db.orm.public.RefreshSession
      .where({ userId: user.id })
      .all();
    for (const session of sessions) {
      await db.orm.public.RefreshSession.where({ id: session.id }).delete();
    }
    const tokens = await db.orm.public.AccountToken
      .where({ userId: user.id })
      .all();
    for (const token of tokens) {
      await db.orm.public.AccountToken.where({ id: token.id }).delete();
    }
    const memberships = await db.orm.public.BusinessMember
      .where({ userId: user.id })
      .all();
    for (const membership of memberships) {
      await db.orm.public.BusinessMember
        .where({ id: membership.id })
        .delete();
      await db.orm.public.Business
        .where({ id: membership.businessId })
        .delete();
    }
    await db.orm.public.User.where({ id: user.id }).delete();
  }
});
