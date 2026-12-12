import "dotenv/config";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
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
    "Payment integration tests only run against localhost/digimart_phase1_test",
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.PAYSTACK_SECRET_KEY = "integration-test-paystack-secret";
process.env.PAYSTACK_WEBHOOK_SECRET = "integration-test-webhook-secret";

let db: (typeof import("../src/prisma/db.js"))["db"];

const createUser = (email: string, role: string) =>
  db.orm.public.User.create({
    email,
    passwordHash: "integration-test-hash",
    firstName: "Integration",
    lastName: role,
    role,
  });

const createOrder = (
  userId: string,
  orderNumber: string,
  totalAmount: string,
  status = "PENDING",
) =>
  db.orm.public.Order.create({
    userId,
    orderNumber,
    totalAmount,
    status,
    shippingFullName: "Integration Customer",
    shippingPhone: "0000000000",
    shippingAddress: "Test Street",
    shippingCity: "Test City",
    shippingState: "Test State",
  });

const createPayment = (
  orderId: string,
  reference: string,
  amount: string,
  status = "PENDING",
) =>
  db.orm.public.Payment.create({
    orderId,
    reference,
    amount,
    provider: "PAYSTACK",
    status,
  });

type JsonResponse = {
  success: boolean;
  message: string;
  data?: {
    id?: string;
    status?: string;
    paymentStatus?: string;
    orderStatus?: string;
    refunds?: Array<{ id: string; status: string }>;
  };
};

test("payment webhooks, admin reconciliation, and idempotent refunds", async () => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET must be configured for payment integration tests");
  }

  const [{ db: testDb }, { default: paymentRoutes }] = await Promise.all([
    import("../src/prisma/db.js"),
    import("../src/routes/payment.routes.js"),
  ]);
  db = testDb;

  const suffix = randomUUID();
  const customer = await createUser(`payment-customer-${suffix}@example.test`, "CUSTOMER");
  const admin = await createUser(`payment-admin-${suffix}@example.test`, "ADMIN");
  const orderNumbers: string[] = [];
  let server: ReturnType<typeof createServer> | undefined;
  const originalFetch = globalThis.fetch;

  try {
    const webhookOrderNumber = `WEBHOOK-${suffix}`;
    const reconcileOrderNumber = `RECONCILE-${suffix}`;
    const refundOrderNumber = `REFUND-${suffix}`;
    orderNumbers.push(
      webhookOrderNumber,
      reconcileOrderNumber,
      refundOrderNumber,
    );

    const webhookOrder = await createOrder(
      customer.id,
      webhookOrderNumber,
      "10.00",
    );
    const reconcileOrder = await createOrder(
      customer.id,
      reconcileOrderNumber,
      "7.00",
    );
    const refundOrder = await createOrder(
      customer.id,
      refundOrderNumber,
      "10.00",
      "PROCESSING",
    );

    const webhookReference = `WEBHOOK-${suffix}`;
    const reconcileReference = `RECONCILE-${suffix}`;
    const refundReference = `REFUND-${suffix}`;
    const webhookPayment = await createPayment(
      webhookOrder.id,
      webhookReference,
      "10.00",
    );
    const reconcilePayment = await createPayment(
      reconcileOrder.id,
      reconcileReference,
      "7.00",
    );
    const refundPayment = await createPayment(
      refundOrder.id,
      refundReference,
      "10.00",
      "SUCCESS",
    );

    const app = express();
    app.use(
      "/api/payments/webhook",
      express.raw({ type: "application/json" }),
    );
    app.use(express.json());
    app.use("/api/payments", paymentRoutes);
    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}/api/payments`;
    const adminToken = jwt.sign(
      { userId: admin.id, role: "ADMIN" },
      jwtSecret,
      {
        expiresIn: "5m",
        issuer: "digimart-api",
        audience: "digimart-client",
      },
    );
    const customerToken = jwt.sign(
      { userId: customer.id, role: "CUSTOMER" },
      jwtSecret,
      {
        expiresIn: "5m",
        issuer: "digimart-api",
        audience: "digimart-client",
      },
    );

    const webhookBody = Buffer.from(
      JSON.stringify({
        event: "charge.success",
        data: {
          status: "success",
          reference: webhookReference,
          amount: 1000,
          currency: "NGN",
          paid_at: new Date().toISOString(),
        },
      }),
    );
    const signature = createHmac(
      "sha512",
      process.env.PAYSTACK_WEBHOOK_SECRET!,
    )
      .update(webhookBody)
      .digest("hex");

    const invalidWebhook = await fetch(`${baseUrl}/webhook`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-paystack-signature": "0".repeat(128),
      },
      body: webhookBody,
    });
    assert.equal(invalidWebhook.status, 401);

    const sendWebhook = () =>
      fetch(`${baseUrl}/webhook`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-paystack-signature": signature,
        },
        body: webhookBody,
      });

    const firstWebhook = await sendWebhook();
    const duplicateWebhook = await sendWebhook();
    assert.equal(firstWebhook.status, 200);
    assert.equal(duplicateWebhook.status, 200);

    let updatedPayment = await db.orm.public.Payment
      .where({ id: webhookPayment.id })
      .first();
    let updatedOrder = await db.orm.public.Order
      .where({ id: webhookOrder.id })
      .first();
    assert.equal(updatedPayment?.status, "SUCCESS");
    assert.equal(updatedOrder?.status, "PROCESSING");
    const webhookActivityLogs = await db.orm.public.AdminActivityLog
      .where({ resourceId: webhookPayment.id })
      .all();
    assert.equal(webhookActivityLogs.length, 1);
    assert.equal(webhookActivityLogs[0].action, "PAYMENT_SUCCEEDED");
    assert.equal(webhookActivityLogs[0].adminId, null);

    let fetchCallCount = 0;
    const providerResponses: Response[] = [
      new Response(
        JSON.stringify({
          status: true,
          message: "Verified",
          data: {
            status: "success",
            reference: reconcileReference,
            amount: 700,
            currency: "NGN",
            paid_at: new Date().toISOString(),
          },
        }),
        { status: 200 },
      ),
      new Response(
        JSON.stringify({
          status: true,
          message: "Refund created",
          data: { id: 9001, status: "pending", amount: 600 },
        }),
        { status: 200 },
      ),
      new Response(
        JSON.stringify({
          status: true,
          message: "Refund fetched",
          data: { id: 9001, status: "processed", amount: 600 },
        }),
        { status: 200 },
      ),
      new Response(
        JSON.stringify({
          status: true,
          message: "Refund processed",
          data: { id: 9002, status: "processed", amount: 400 },
        }),
        { status: 200 },
      ),
    ];
    globalThis.fetch = async (input, init) => {
      const requestUrl =
        input instanceof Request ? input.url : String(input);

      if (!requestUrl.startsWith("https://api.paystack.co/")) {
        return originalFetch(input, init);
      }

      fetchCallCount += 1;
      const response = providerResponses.shift();

      if (!response) {
        throw new Error("Unexpected Paystack request in integration test");
      }

      return response;
    };

    const forbiddenReconciliation = await fetch(
      `${baseUrl}/admin/${reconcilePayment.id}/reconcile`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${customerToken}` },
      },
    );
    assert.equal(forbiddenReconciliation.status, 403);
    assert.equal(fetchCallCount, 0);

    const reconciliation = await fetch(
      `${baseUrl}/admin/${reconcilePayment.id}/reconcile`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
      },
    );
    assert.equal(reconciliation.status, 200);
    updatedPayment = await db.orm.public.Payment
      .where({ id: reconcilePayment.id })
      .first();
    updatedOrder = await db.orm.public.Order
      .where({ id: reconcileOrder.id })
      .first();
    assert.equal(updatedPayment?.status, "SUCCESS");
    assert.equal(updatedOrder?.status, "PROCESSING");
    const reconciliationActivityLogs = await db.orm.public.AdminActivityLog
      .where({ resourceId: reconcilePayment.id })
      .all();
    assert.deepEqual(
      reconciliationActivityLogs.map((activityLog) => activityLog.action).sort(),
      ["PAYMENT_SUCCEEDED", "RECONCILE"],
    );

    const invalidRefund = await fetch(
      `${baseUrl}/admin/${refundPayment.id}/refunds`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
          "idempotency-key": `refund-${suffix}-invalid`,
        },
        body: JSON.stringify({ amount: 0 }),
      },
    );
    assert.equal(invalidRefund.status, 400);
    assert.equal(fetchCallCount, 1);

    const refundResponse = await fetch(
      `${baseUrl}/admin/${refundPayment.id}/refunds`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
          "idempotency-key": `refund-${suffix}-1`,
        },
        body: JSON.stringify({ amount: 6, reason: "Partial test refund" }),
      },
    );
    assert.equal(refundResponse.status, 202);
    const pendingRefundBody = (await refundResponse.json()) as JsonResponse;
    assert.ok(pendingRefundBody.data?.id);
    const pendingRefundId = pendingRefundBody.data.id;

    const repeatedRefund = await fetch(
      `${baseUrl}/admin/${refundPayment.id}/refunds`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
          "idempotency-key": `refund-${suffix}-1`,
        },
        body: JSON.stringify({ amount: 6, reason: "Partial test refund" }),
      },
    );
    assert.equal(repeatedRefund.status, 202);
    assert.equal(fetchCallCount, 2);

    const reconcileRefund = await fetch(
      `${baseUrl}/admin/refunds/${pendingRefundId}/reconcile`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
      },
    );
    assert.equal(reconcileRefund.status, 200);
    const processedRefundBody = (await reconcileRefund.json()) as JsonResponse;
    assert.equal(processedRefundBody.data?.status, "PROCESSED");

    const finalRefund = await fetch(
      `${baseUrl}/admin/${refundPayment.id}/refunds`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
          "idempotency-key": `refund-${suffix}-2`,
        },
        body: JSON.stringify({ amount: 4, reason: "Final test refund" }),
      },
    );
    assert.equal(finalRefund.status, 201);
    const finalRefundBody = (await finalRefund.json()) as JsonResponse;
    assert.ok(finalRefundBody.data?.id);

    updatedPayment = await db.orm.public.Payment
      .where({ id: refundPayment.id })
      .first();
    assert.equal(updatedPayment?.status, "REFUNDED");

    const refunds = await db.orm.public.Refund
      .where({ paymentId: refundPayment.id })
      .all();
    assert.equal(refunds.length, 2);
    assert.equal(
      refunds.reduce((total, refund) => total + Number(refund.amount), 0),
      10,
    );

    const listedPayments = await fetch(
      `${baseUrl}/admin/all?status=REFUNDED&orderId=${refundOrder.id}`,
      { headers: { authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(listedPayments.status, 200);
    const listedPaymentBody = (await listedPayments.json()) as {
      data: Array<{ id: string; customer: { email: string } | null }>;
    };
    assert.equal(listedPaymentBody.data.length, 1);
    assert.equal(listedPaymentBody.data[0].id, refundPayment.id);
    assert.equal(listedPaymentBody.data[0].customer?.email, customer.email);

    const listedRefunds = await fetch(
      `${baseUrl}/admin/refunds?status=PROCESSED&paymentId=${refundPayment.id}`,
      { headers: { authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(listedRefunds.status, 200);
    const listedRefundBody = (await listedRefunds.json()) as {
      data: Array<{ id: string; status: string }>;
    };
    assert.equal(listedRefundBody.data.length, 2);
    assert.ok(listedRefundBody.data.every((refund) => refund.status === "PROCESSED"));

    const paymentDetails = await fetch(
      `${baseUrl}/admin/${refundPayment.id}`,
      { headers: { authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(paymentDetails.status, 200);
    const paymentDetailsBody =
      (await paymentDetails.json()) as JsonResponse;
    assert.equal(paymentDetailsBody.data?.refunds?.length, 2);
  } finally {
    if (server) {
      const listeningServer = server;
      await new Promise<void>((resolve, reject) => {
        listeningServer.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    }

    globalThis.fetch = originalFetch;

    const deleteActivityLogsForResource = async (resourceId: string) => {
      const logs = await db.orm.public.AdminActivityLog
        .where({ resourceId })
        .all();

      for (const log of logs) {
        await db.orm.public.AdminActivityLog
          .where({ id: log.id })
          .delete();
      }
    };

    for (const orderNumber of orderNumbers) {
      const order = await db.orm.public.Order
        .where({ orderNumber })
        .first();

      if (order) {
        const payments = await db.orm.public.Payment
          .where({ orderId: order.id })
          .all();

        for (const payment of payments) {
          const refunds = await db.orm.public.Refund
            .where({ paymentId: payment.id })
            .all();

          for (const refund of refunds) {
            await deleteActivityLogsForResource(refund.id);
            await db.orm.public.Refund.where({ id: refund.id }).delete();
          }

          await deleteActivityLogsForResource(payment.id);
          await db.orm.public.Payment.where({ id: payment.id }).delete();
        }

        await db.orm.public.OrderItem
          .where({ orderId: order.id })
          .delete();
        await db.orm.public.Order.where({ id: order.id }).delete();
      }
    }

    const activityLogs = await db.orm.public.AdminActivityLog
      .where({ adminId: admin.id })
      .all();

    for (const activityLog of activityLogs) {
      await db.orm.public.AdminActivityLog
        .where({ id: activityLog.id })
        .delete();
    }

    await db.orm.public.User.where({ id: customer.id }).delete();
    await db.orm.public.User.where({ id: admin.id }).delete();
  }
});
