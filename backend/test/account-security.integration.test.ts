import "dotenv/config";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { privateFileStorage } from "../src/services/file-storage.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL must point to the dedicated local test database");
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = "test";

test("account refresh, logout, verification and password reset lifecycle", async () => {
  const [{ db }, { default: authRoutes }, { default: supportRoutes }, { default: procurementRoutes }, { default: operationsRoutes }] = await Promise.all([
    import("../src/prisma/db.js"),
    import("../src/routes/auth.routes.js"),
    import("../src/routes/support.routes.js"),
    import("../src/routes/procurement.routes.js"),
    import("../src/routes/operations.routes.js"),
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
  let operationsAdminId: string | undefined;
  try {
    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    app.use("/api/support", supportRoutes);
    app.use("/api/procurement", procurementRoutes);
    app.use("/api/operations", operationsRoutes);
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
    const supportBody = await supportCreate.json() as {
      data: { id: string };
    };

    const attachmentForm = new FormData();
    attachmentForm.append(
      "file",
      new Blob(["private support evidence"], { type: "text/plain" }),
      "evidence.txt",
    );
    const attachmentCreate = await fetch(
      `http://127.0.0.1:${address.port}/api/support/${supportBody.data.id}/attachments`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
        },
        body: attachmentForm,
      },
    );
    assert.equal(attachmentCreate.status, 201);
    const attachmentBody = await attachmentCreate.json() as {
      data: { id: string; scanStatus: string };
    };
    assert.equal(attachmentBody.data.scanStatus, "CLEAN");

    const attachmentDownload = await fetch(
      `http://127.0.0.1:${address.port}/api/support/attachments/${attachmentBody.data.id}/download`,
      { headers: { authorization: `Bearer ${loginBody.data.token}` } },
    );
    assert.equal(attachmentDownload.status, 200);
    assert.equal(await attachmentDownload.text(), "private support evidence");

    const infectedForm = new FormData();
    infectedForm.append(
      "file",
      new Blob([
        "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
      ], { type: "text/plain" }),
      "infected.txt",
    );
    const infectedUpload = await fetch(
      `http://127.0.0.1:${address.port}/api/support/${supportBody.data.id}/attachments`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
        },
        body: infectedForm,
      },
    );
    assert.equal(infectedUpload.status, 422);

    const enquiryCreate = await fetch(
      `http://127.0.0.1:${address.port}/api/operations/enquiries`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Integration Enquirer",
          email: `enquiry-${suffix}@example.test`,
          subject: "Enterprise pricing",
          message: "Please send procurement information",
        }),
      },
    );
    assert.equal(enquiryCreate.status, 201);

    const adminUser = await db.orm.public.User.create({
      email: `operations-admin-${suffix}@example.test`,
      passwordHash,
      firstName: "Operations",
      lastName: "Admin",
      role: "ADMIN",
    });
    operationsAdminId = adminUser.id;
    const adminToken = jwt.sign(
      { userId: adminUser.id, role: "ADMIN" },
      process.env.JWT_SECRET!,
      {
        expiresIn: "5m",
        issuer: "digimart-api",
        audience: "digimart-client",
      },
    );
    const analytics = await fetch(
      `http://127.0.0.1:${address.port}/api/operations/analytics`,
      { headers: { authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(analytics.status, 200);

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
    const enquiries = await db.orm.public.ContactEnquiry
      .all();
    for (const enquiry of enquiries) {
      if (enquiry.email.includes(suffix)) {
        await db.orm.public.ContactEnquiry
          .where({ id: enquiry.id })
          .delete();
      }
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
    const tickets = await db.orm.public.SupportTicket
      .where({ customerId: user.id })
      .all();
    for (const ticket of tickets) {
      const attachments = await db.orm.public.SupportTicketAttachment
        .where({ ticketId: ticket.id })
        .all();
      for (const attachment of attachments) {
        const storageKey = attachment.storageUrl
          .replace("/api/support/attachments/", "");
        await privateFileStorage.delete(storageKey);
        await db.orm.public.SupportTicketAttachment
          .where({ id: attachment.id })
          .delete();
      }
      const messages = await db.orm.public.SupportTicketMessage
        .where({ ticketId: ticket.id })
        .all();
      for (const message of messages) {
        await db.orm.public.SupportTicketMessage
          .where({ id: message.id })
          .delete();
      }
      await db.orm.public.SupportTicket
        .where({ id: ticket.id })
        .delete();
    }
    if (operationsAdminId) {
      await db.orm.public.User.where({ id: operationsAdminId }).delete();
    }
    await db.orm.public.User.where({ id: user.id }).delete();
  }
});
