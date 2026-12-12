import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL must point to the dedicated local test database");
}

const testDatabase = new URL(testDatabaseUrl);
if (
  !["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname) ||
  testDatabase.pathname !== "/digimart_phase1_test"
) {
  throw new Error(
    "Business account integration tests only run against localhost/digimart_phase1_test",
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = "test";

type JsonResponse = {
  success: boolean;
  message: string;
  data?: any;
};

test("business profiles, memberships, invitations, notifications and admin lifecycle", async () => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error("JWT_SECRET must be configured for business account integration tests");
  }

  const [{ db }, { default: procurementRoutes }, { default: operationsRoutes }, { default: adminRoutes }] =
    await Promise.all([
      import("../src/prisma/db.js"),
      import("../src/routes/procurement.routes.js"),
      import("../src/routes/operations.routes.js"),
      import("../src/routes/admin.routes.js"),
    ]);

  const suffix = randomUUID();
  const owner = await db.orm.public.User.create({
    email: `owner-${suffix}@example.test`,
    passwordHash: "integration-test-hash",
    firstName: "Business",
    lastName: "Owner",
  });
  const outsider = await db.orm.public.User.create({
    email: `outsider-${suffix}@example.test`,
    passwordHash: "integration-test-hash",
    firstName: "Outside",
    lastName: "User",
  });
  const employee = await db.orm.public.User.create({
    email: `employee-${suffix}@example.test`,
    passwordHash: "integration-test-hash",
    firstName: "Business",
    lastName: "Employee",
  });
  const admin = await db.orm.public.User.create({
    email: `admin-${suffix}@example.test`,
    passwordHash: "integration-test-hash",
    firstName: "Platform",
    lastName: "Admin",
    role: "ADMIN",
  });

  const signToken = (userId: string, role: string) =>
    jwt.sign({ userId, role }, jwtSecret, {
      expiresIn: "5m",
      issuer: "digimart-api",
      audience: "digimart-client",
    });

  const ownerToken = signToken(owner.id, "CUSTOMER");
  const outsiderToken = signToken(outsider.id, "CUSTOMER");
  const adminToken = signToken(admin.id, "ADMIN");
  let employeeToken = signToken(employee.id, "CUSTOMER");

  let server: ReturnType<typeof createServer> | undefined;
  try {
    const app = express();
    app.use(express.json());
    app.use("/api/procurement", procurementRoutes);
    app.use("/api/operations", operationsRoutes);
    app.use("/api/admin", adminRoutes);
    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${address.port}`;
    const request = async (
      path: string,
      method: string,
      token: string | null,
      body?: unknown,
    ): Promise<{ status: number; body: JsonResponse }> => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const responseBody = (await response.json()) as JsonResponse;
      return { status: response.status, body: responseBody };
    };

    // Business registration creates an owner membership
    const registered = await request("/api/procurement/businesses", "POST", ownerToken, {
      legalName: `Tenant Test Business ${suffix}`,
      email: `biz-${suffix}@example.test`,
      industry: "Technology",
      businessType: "Corporate",
    });
    assert.equal(registered.status, 201);
    const businessId = registered.body.data.id as string;

    // Owner can read the profile; an unrelated user cannot
    const ownerView = await request(`/api/procurement/businesses/${businessId}`, "GET", ownerToken);
    assert.equal(ownerView.status, 200);
    assert.equal(ownerView.body.data.membershipRole, "OWNER");
    const outsiderView = await request(`/api/procurement/businesses/${businessId}`, "GET", outsiderToken);
    assert.equal(outsiderView.status, 403);
    const anonymousView = await request(`/api/procurement/businesses/${businessId}`, "GET", null);
    assert.equal(anonymousView.status, 401);

    // Profile updates are owner-only and validated
    const outsiderPatch = await request(`/api/procurement/businesses/${businessId}`, "PATCH", outsiderToken, {
      tradingName: "Should Not Apply",
    });
    assert.equal(outsiderPatch.status, 403);
    const invalidPatch = await request(`/api/procurement/businesses/${businessId}`, "PATCH", ownerToken, {
      website: 42,
    });
    assert.equal(invalidPatch.status, 400);
    const profilePatch = await request(`/api/procurement/businesses/${businessId}`, "PATCH", ownerToken, {
      tradingName: "Tenant Trading Co",
      website: "https://tenant.example.test",
    });
    assert.equal(profilePatch.status, 200);
    assert.equal(profilePatch.body.data.tradingName, "Tenant Trading Co");

    // Members listing is tenant-scoped
    const outsiderMembers = await request(`/api/procurement/businesses/${businessId}/members`, "GET", outsiderToken);
    assert.equal(outsiderMembers.status, 403);
    const members = await request(`/api/procurement/businesses/${businessId}/members`, "GET", ownerToken);
    assert.equal(members.status, 200);
    assert.equal(members.body.data.length, 1);
    assert.equal(members.body.data[0].role, "OWNER");
    assert.equal(members.body.data[0].email, owner.email);

    // Invitation lifecycle: create, list without token hashes, resend, accept
    const invitation = await request(`/api/procurement/businesses/${businessId}/invitations`, "POST", ownerToken, {
      email: employee.email,
      role: "EMPLOYEE",
    });
    assert.equal(invitation.status, 201);
    const invitationId = invitation.body.data.invitationId as string;
    const firstToken = invitation.body.data.invitationToken as string;
    assert.ok(firstToken);

    const invitationList = await request(`/api/procurement/businesses/${businessId}/invitations`, "GET", ownerToken);
    assert.equal(invitationList.status, 200);
    assert.equal(invitationList.body.data.length, 1);
    assert.ok(!("tokenHash" in invitationList.body.data[0]));

    const employeeInviteDenied = await request(
      `/api/procurement/businesses/${businessId}/invitations`,
      "POST",
      employeeToken,
      { email: outsider.email, role: "EMPLOYEE" },
    );
    assert.equal(employeeInviteDenied.status, 403);

    const resent = await request(
      `/api/procurement/businesses/${businessId}/invitations/${invitationId}/resend`,
      "POST",
      ownerToken,
    );
    assert.equal(resent.status, 201);
    const secondToken = resent.body.data.invitationToken as string;
    assert.ok(secondToken);
    assert.notEqual(secondToken, firstToken);

    const staleAccept = await request(`/api/procurement/invitations/${firstToken}/accept`, "POST", employeeToken);
    assert.equal(staleAccept.status, 400);

    const wrongEmailAccept = await request(`/api/procurement/invitations/${secondToken}/accept`, "POST", outsiderToken);
    assert.equal(wrongEmailAccept.status, 403);

    const accept = await request(`/api/procurement/invitations/${secondToken}/accept`, "POST", employeeToken);
    assert.equal(accept.status, 200);

    // Expired invitations are rejected even with a valid token
    const expiryInvitation = await request(
      `/api/procurement/businesses/${businessId}/invitations`,
      "POST",
      ownerToken,
      { email: outsider.email, role: "BUYER" },
    );
    assert.equal(expiryInvitation.status, 201);
    const expiryToken = expiryInvitation.body.data.invitationToken as string;
    await db.orm.public.BusinessInvitation
      .where({ id: expiryInvitation.body.data.invitationId })
      .update({ expiresAt: new Date(Date.now() - 1000) });
    const expiredAccept = await request(`/api/procurement/invitations/${expiryToken}/accept`, "POST", outsiderToken);
    assert.equal(expiredAccept.status, 400);
    const outsiderMemberships = await db.orm.public.BusinessMember
      .where({ businessId, userId: outsider.id })
      .all();
    assert.equal(outsiderMemberships.length, 0);

    const membersAfterJoin = await request(`/api/procurement/businesses/${businessId}/members`, "GET", employeeToken);
    assert.equal(membersAfterJoin.status, 200);
    assert.equal(membersAfterJoin.body.data.length, 2);

    // An employee cannot manage profile, invitations or memberships
    const employeeProfilePatch = await request(`/api/procurement/businesses/${businessId}`, "PATCH", employeeToken, {
      tradingName: "Employee Takeover",
    });
    assert.equal(employeeProfilePatch.status, 403);
    const employeeMemberStatus = await request(
      `/api/procurement/businesses/${businessId}/members/${invitationId}/status`,
      "PATCH",
      employeeToken,
      { status: "REMOVED" },
    );
    assert.equal(employeeMemberStatus.status, 403);

    // Owner removes the employee; access is revoked immediately
    const memberList = await request(`/api/procurement/businesses/${businessId}/members`, "GET", ownerToken);
    const employeeMembership = memberList.body.data.find(
      (member: { email: string | null }) => member.email === employee.email,
    );
    assert.ok(employeeMembership);
    const removal = await request(
      `/api/procurement/businesses/${businessId}/members/${employeeMembership.id}/status`,
      "PATCH",
      ownerToken,
      { status: "REMOVED" },
    );
    assert.equal(removal.status, 200);
    const revokedView = await request(`/api/procurement/businesses/${businessId}`, "GET", employeeToken);
    assert.equal(revokedView.status, 403);

    // Verification submission notifies the owner and records activity
    const submitVerification = await request(
      `/api/procurement/businesses/${businessId}/verification`,
      "POST",
      ownerToken,
    );
    assert.equal(submitVerification.status, 200);

    const unreadBeforeReview = await request("/api/operations/notifications/unread-count", "GET", ownerToken);
    assert.equal(unreadBeforeReview.status, 200);
    assert.ok(unreadBeforeReview.body.data.unreadCount >= 1);

    // Admin verification review notifies the owner
    const review = await request(
      `/api/procurement/businesses/${businessId}/verification/review`,
      "PATCH",
      adminToken,
      { status: "VERIFIED", note: "CAC documents confirmed" },
    );
    assert.equal(review.status, 200);
    assert.equal(review.body.data.verificationStatus, "VERIFIED");

    const unreadAfterReview = await request("/api/operations/notifications/unread-count", "GET", ownerToken);
    assert.ok(unreadAfterReview.body.data.unreadCount > unreadBeforeReview.body.data.unreadCount);

    // Admin business management is admin-only
    const adminListDenied = await request("/api/admin/businesses", "GET", ownerToken);
    assert.equal(adminListDenied.status, 403);

    const adminList = await request(
      `/api/admin/businesses?search=${encodeURIComponent(`Tenant Test Business ${suffix}`)}`,
      "GET",
      adminToken,
    );
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data.pagination.total, 1);
    assert.equal(adminList.body.data.businesses[0].id, businessId);

    const adminDetail = await request(`/api/admin/businesses/${businessId}`, "GET", adminToken);
    assert.equal(adminDetail.status, 200);
    assert.equal(adminDetail.body.data.legalName, `Tenant Test Business ${suffix}`);
    assert.ok(adminDetail.body.data.members.length >= 1);

    const statusDenied = await request(`/api/admin/businesses/${businessId}/status`, "PATCH", ownerToken, {
      status: "SUSPENDED",
    });
    assert.equal(statusDenied.status, 403);

    const invalidStatus = await request(`/api/admin/businesses/${businessId}/status`, "PATCH", adminToken, {
      status: "NOT_A_STATUS",
    });
    assert.equal(invalidStatus.status, 400);

    const suspend = await request(`/api/admin/businesses/${businessId}/status`, "PATCH", adminToken, {
      status: "SUSPENDED",
      reason: "Pending fraud review",
    });
    assert.equal(suspend.status, 200);
    assert.equal(suspend.body.data.status, "SUSPENDED");

    // Business activity trail is owner/approver scoped
    const outsiderActivity = await request(`/api/procurement/businesses/${businessId}/activity`, "GET", outsiderToken);
    assert.equal(outsiderActivity.status, 403);
    const activity = await request(`/api/procurement/businesses/${businessId}/activity`, "GET", ownerToken);
    assert.equal(activity.status, 200);
    const activityActions = activity.body.data.map((entry: { action: string }) => entry.action);
    assert.ok(activityActions.includes("BUSINESS_PROFILE_UPDATED"));
    assert.ok(activityActions.includes("BUSINESS_INVITATION_ACCEPTED"));
    assert.ok(activityActions.includes("BUSINESS_VERIFICATION_SUBMITTED"));
    assert.ok(activityActions.includes("BUSINESS_VERIFICATION_REVIEWED"));
    assert.ok(activityActions.includes("BUSINESS_MEMBER_UPDATED"));

    // Mark-all-read clears the owner's unread notifications
    const readAll = await request("/api/operations/notifications/read-all", "PATCH", ownerToken);
    assert.equal(readAll.status, 200);
    const unreadAfterReadAll = await request("/api/operations/notifications/unread-count", "GET", ownerToken);
    assert.equal(unreadAfterReadAll.body.data.unreadCount, 0);
  } finally {
    server?.close();
  }
});
