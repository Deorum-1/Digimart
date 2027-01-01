import "dotenv/config";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { privateFileStorage } from "../src/services/file-storage.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to the dedicated local test database");
}

const testDatabase = new URL(databaseUrl);
if (
  !["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname) ||
  testDatabase.pathname !== "/digimart_phase1_test"
) {
  throw new Error(
    "Account security integration tests only run against localhost/digimart_phase1_test",
  );
}

process.env.NODE_ENV = "test";

test("account refresh, logout, verification and password reset lifecycle", async () => {
  const [
    { db },
    { default: authRoutes },
    { default: supportRoutes },
    { default: procurementRoutes },
    { default: operationsRoutes },
    { csrfProtection },
  ] = await Promise.all([
    import("../src/prisma/db.js"),
    import("../src/routes/auth.routes.js"),
    import("../src/routes/support.routes.js"),
    import("../src/routes/procurement.routes.js"),
    import("../src/routes/operations.routes.js"),
    import("../src/middleware/csrf.middleware.js"),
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
    app.use(cookieParser());
    app.use(express.json());
    app.use(csrfProtection);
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

    const cookieLogin = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-auth-mode": "cookie",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(cookieLogin.status, 200);
    const cookieLoginBody = await cookieLogin.json() as {
      data: { token?: string; refreshToken?: string; user: { id: string } };
    };
    assert.equal(cookieLoginBody.data.token, undefined);
    assert.equal(cookieLoginBody.data.refreshToken, undefined);
    assert.deepEqual(cookieLoginBody.data.user, {
      id: user.id,
      email,
      firstName: "Account",
      lastName: "Security",
      role: user.role,
    });
    const setCookies = cookieLogin.headers.getSetCookie();
    assert.ok(setCookies.some((value) =>
      value.startsWith("digimart_access=") && value.includes("HttpOnly"),
    ));
    assert.ok(setCookies.some((value) =>
      value.startsWith("digimart_refresh=") && value.includes("HttpOnly"),
    ));
    const cookieHeader = setCookies
      .map((value) => value.split(";")[0])
      .join("; ");
    const csrfToken = setCookies
      .find((value) => value.startsWith("digimart_csrf="))
      ?.split(";")[0]
      .slice("digimart_csrf=".length);
    assert.ok(csrfToken);

    const cookieMe = await fetch(`${baseUrl}/me`, {
      headers: {
        cookie: cookieHeader,
        "x-auth-mode": "cookie",
      },
    });
    assert.equal(cookieMe.status, 200);

    const csrfRejectedLogout = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: {
        cookie: cookieHeader,
        "x-auth-mode": "cookie",
        origin: "http://localhost:3000",
      },
    });
    assert.equal(csrfRejectedLogout.status, 403);

    const cookieLogout = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: {
        cookie: cookieHeader,
        "x-auth-mode": "cookie",
        "x-csrf-token": csrfToken,
        origin: "http://localhost:3000",
      },
    });
    assert.equal(cookieLogout.status, 200);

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

    const verificationSubmit = await fetch(
      `http://127.0.0.1:${address.port}/api/procurement/businesses/${businessBody.data.id}/verification`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(verificationSubmit.status, 200);

    const invitationCreate = await fetch(
      `http://127.0.0.1:${address.port}/api/procurement/businesses/${businessBody.data.id}/invitations`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email,
          role: "EMPLOYEE",
        }),
      },
    );
    assert.equal(invitationCreate.status, 201);
    const invitationBody = await invitationCreate.json() as {
      data: { invitationToken: string };
    };
    assert.ok(invitationBody.data.invitationToken);

    const invitationAccept = await fetch(
      `http://127.0.0.1:${address.port}/api/procurement/invitations/${invitationBody.data.invitationToken}/accept`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(invitationAccept.status, 200);

    const preferencesGet = await fetch(
      `http://127.0.0.1:${address.port}/api/auth/notification-preferences`,
      { headers: { authorization: `Bearer ${loginBody.data.token}` } },
    );
    assert.equal(preferencesGet.status, 200);
    const preferencesUpdate = await fetch(
      `http://127.0.0.1:${address.port}/api/auth/notification-preferences`,
      {
        method: "PUT",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          emailEnabled: true,
          smsEnabled: false,
          marketing: true,
        }),
      },
    );
    assert.equal(preferencesUpdate.status, 200);

    const phoneChangeRequest = await fetch(
      `http://127.0.0.1:${address.port}/api/auth/contact-change/request`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          type: "PHONE_CHANGE",
          value: "+2347048797073",
        }),
      },
    );
    assert.equal(phoneChangeRequest.status, 201);
    const phoneChangeBody = await phoneChangeRequest.json() as {
      data: { verificationToken: string };
    };
    const phoneChangeVerify = await fetch(
      `http://127.0.0.1:${address.port}/api/auth/contact-change/verify`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: phoneChangeBody.data.verificationToken }),
      },
    );
    assert.equal(phoneChangeVerify.status, 200);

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

    const internalMessage = await fetch(
      `http://127.0.0.1:${address.port}/api/support/${supportBody.data.id}/messages`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          message: "Internal staff note",
          isInternal: true,
        }),
      },
    );
    assert.equal(internalMessage.status, 201);

    const customerMessages = await fetch(
      `http://127.0.0.1:${address.port}/api/support/${supportBody.data.id}/messages`,
      { headers: { authorization: `Bearer ${loginBody.data.token}` } },
    );
    assert.equal(customerMessages.status, 200);
    const customerMessagesBody = await customerMessages.json() as {
      data: Array<{ message: string; isInternal: boolean }>;
    };
    assert.ok(customerMessagesBody.data.every((message) => !message.isInternal));

    const adminMessages = await fetch(
      `http://127.0.0.1:${address.port}/api/support/${supportBody.data.id}/messages`,
      { headers: { authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(adminMessages.status, 200);
    const adminMessagesBody = await adminMessages.json() as {
      data: Array<{ message: string; isInternal: boolean }>;
    };
    assert.ok(adminMessagesBody.data.some((message) =>
      message.message === "Internal staff note" && message.isInternal,
    ));

    const verificationReview = await fetch(
      `http://127.0.0.1:${address.port}/api/procurement/businesses/${businessBody.data.id}/verification/review`,
      {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          status: "VERIFIED",
          note: "Integration verification review",
        }),
      },
    );
    assert.equal(verificationReview.status, 200);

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
    const resetLoginBody = await resetLogin.json() as {
      data: { token: string; refreshToken: string };
    };

    const changePassword = await fetch(`${baseUrl}/change-password`, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${resetLoginBody.data.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        currentPassword: "Another-strong-test-password",
        newPassword: "Yet-another-strong-test-password",
      }),
    });
    assert.equal(changePassword.status, 200);

    const revokedRefresh = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: resetLoginBody.data.refreshToken }),
    });
    assert.equal(revokedRefresh.status, 401);

    const deletionRequest = await fetch(`${baseUrl}/deletion-request`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${resetLoginBody.data.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ reason: "Integration test account closure" }),
    });
    assert.equal(deletionRequest.status, 201);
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
    const preferences = await db.orm.public.NotificationPreferences
      .where({ userId: user.id })
      .first();
    if (preferences) {
      await db.orm.public.NotificationPreferences
        .where({ id: preferences.id })
        .delete();
    }
    const deletionRequests = await db.orm.public.AccountDeletionRequest
      .where({ userId: user.id })
      .all();
    for (const deletionRequest of deletionRequests) {
      await db.orm.public.AccountDeletionRequest
        .where({ id: deletionRequest.id })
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
