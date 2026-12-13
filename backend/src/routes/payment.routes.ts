
import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { Pool } from "pg";
import { db } from "../prisma/db.js";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";

const router = Router();
const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
});

type PaystackInitializeResponse = {
  status: boolean;
  message: string;
  data?: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
};

type PaystackVerifyResponse = {
  status: boolean;
  message: string;
  data?: {
    status: string;
    reference: string;
    amount: number;
    currency: string;
    paid_at: string;
  };
};

type PaystackWebhookEvent = {
  event: string;
  data: {
    status: string;
    reference: string;
    amount: number;
    currency: string;
    paid_at?: string;
  };
};

type PaystackRefundResponse = {
  status: boolean;
  message: string;
  data?: {
    id?: number | string;
    status: string;
    amount: number;
    failure_message?: string | null;
  };
};

const verifyPaystackTransaction = async (
  reference: string,
  secretKey: string,
) => {
  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
    },
  );

  let result: PaystackVerifyResponse;

  try {
    result = (await response.json()) as PaystackVerifyResponse;
  } catch {
    return { ok: false as const, message: "Invalid Paystack response" };
  }

  if (!response.ok || !result.status || !result.data) {
    return {
      ok: false as const,
      message: result.message || "Paystack verification failed",
    };
  }

  return { ok: true as const, transaction: result.data };
};

const settleSuccessfulPayment = async (
  paymentId: string,
  orderId: string,
  paidAt: Date,
) => {
  const processed = await db.transaction(async (tx) => {
    const orders = await tx.orm.public.Order.where({ id: orderId })
      .forUpdate()
      .limit(1)
      .all();
    const payments = await tx.orm.public.Payment.where({ id: paymentId })
      .forUpdate()
      .limit(1)
      .all();
    const order = orders[0];
    const payment = payments[0];

    if (
      !order ||
      !payment ||
      order.status !== "PENDING" ||
      payment.status !== "PENDING"
    ) {
      return false;
    }

    const updatedPayment = await tx.orm.public.Payment.where({
      id: payment.id,
      status: "PENDING",
    }).update({
      status: "SUCCESS",
      paidAt,
    });

    if (!updatedPayment) {
      return false;
    }

    const updatedOrder = await tx.orm.public.Order.where({
      id: order.id,
      status: "PENDING",
    }).update({
      status: "PROCESSING",
    });

    if (!updatedOrder) {
      throw new Error("Order status changed while settling payment");
    }

    await tx.orm.public.Notification.create({
      userId: order.userId,
      type: "PAYMENT",
      title: "Payment confirmed",
      body: `We received your payment of ₦${Number(payment.amount).toFixed(2)} for order ${order.orderNumber}. Your order is now being processed.`,
    });

    return true;
  });

  if (processed) {
    await logAdminActivity({
      adminId: null,
      action: "PAYMENT_SUCCEEDED",
      resourceType: "PAYMENT",
      resourceId: paymentId,
      description: "Payment verified and order moved to processing",
    });
  }

  return processed;
};

const updatePaymentRefundStatus = (paymentId: string) =>
  db.transaction(async (tx) => {
    const payments = await tx.orm.public.Payment.where({ id: paymentId })
      .forUpdate()
      .limit(1)
      .all();
    const payment = payments[0];

    if (!payment || payment.status === "REFUNDED") {
      return;
    }

    const refunds = await tx.orm.public.Refund
      .where({ paymentId })
      .all();
    const refundedAmount = refunds
      .filter((refund) => refund.status === "PROCESSED")
      .reduce(
        (total, refund) => total + Math.round(Number(refund.amount) * 100),
        0,
      );
    const paymentAmount = Math.round(Number(payment.amount) * 100);

    if (refundedAmount >= paymentAmount) {
      await tx.orm.public.Payment.where({ id: paymentId }).update({
        status: "REFUNDED",
      });
    }
  });

// POST /api/payments/webhook
router.post("/webhook", async (req, res) => {
  try {
    const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;

    if (!webhookSecret) {
      res.status(500).json({
        success: false,
        message: "Webhook secret is not configured",
      });
      return;
    }

    if (!Buffer.isBuffer(req.body)) {
      res.status(400).json({
        success: false,
        message: "Invalid webhook body",
      });
      return;
    }

    const rawBody = req.body;
    const signatureHeader = req.headers["x-paystack-signature"];

    if (typeof signatureHeader !== "string") {
      res.status(401).json({
        success: false,
        message: "Missing Paystack signature",
      });
      return;
    }

    if (!/^[a-f0-9]{128}$/i.test(signatureHeader)) {
      res.status(401).json({
        success: false,
        message: "Invalid Paystack signature format",
      });
      return;
    }

    const expectedSignature = createHmac("sha512", webhookSecret)
      .update(rawBody)
      .digest("hex");
    const isValid = timingSafeEqual(
      Buffer.from(expectedSignature, "hex"),
      Buffer.from(signatureHeader, "hex"),
    );

    if (!isValid) {
      res.status(401).json({
        success: false,
        message: "Invalid Paystack signature",
      });
      return;
    }

    let event: PaystackWebhookEvent;

    try {
      event = JSON.parse(rawBody.toString("utf8")) as PaystackWebhookEvent;
    } catch {
      res.status(400).json({
        success: false,
        message: "Invalid webhook JSON",
      });
      return;
    }

    if (event.event !== "charge.success") {
      res.status(200).json({
        success: true,
        message: "Webhook received",
      });
      return;
    }

    const transaction = event.data;

    if (
      !transaction ||
      transaction.status !== "success" ||
      typeof transaction.reference !== "string" ||
      !transaction.reference ||
      !Number.isSafeInteger(transaction.amount) ||
      transaction.amount <= 0 ||
      transaction.currency !== "NGN"
    ) {
      res.status(200).json({
        success: true,
        message: "Transaction was not processed",
      });
      return;
    }

    const payment = await db.orm.public.Payment
      .where({ reference: transaction.reference })
      .first();

    if (!payment) {
      console.error("Webhook payment not found:", transaction.reference);

      res.status(200).json({
        success: true,
        message: "Payment record not found",
      });
      return;
    }

    const expectedAmount = Math.round(Number(payment.amount) * 100);

    if (transaction.amount !== expectedAmount) {
      console.error("Webhook amount mismatch:", transaction.reference);

      res.status(200).json({
        success: true,
        message: "Transaction amount did not match",
      });
      return;
    }

    if (payment.status === "SUCCESS") {
      res.status(200).json({
        success: true,
        message: "Payment already processed",
      });
      return;
    }

    if (payment.status !== "PENDING") {
      res.status(200).json({
        success: true,
        message: "Payment is not awaiting confirmation",
      });
      return;
    }

    const order = await db.orm.public.Order
      .where({ id: payment.orderId })
      .first();

    if (!order) {
      console.error("Webhook order not found:", payment.orderId);

      res.status(200).json({
        success: true,
        message: "Associated order not found",
      });
      return;
    }

    const paidAt = transaction.paid_at
      ? new Date(transaction.paid_at)
      : new Date();

    if (Number.isNaN(paidAt.getTime())) {
      res.status(400).json({
        success: false,
        message: "Invalid payment date",
      });
      return;
    }

    const processed = await settleSuccessfulPayment(
      payment.id,
      order.id,
      paidAt,
    );

    res.status(200).json({
      success: true,
      message: processed
        ? "Webhook processed successfully"
        : "Payment was already processed",
    });
  } catch (error) {
    console.error("Paystack webhook error:", error);

    res.status(500).json({
      success: false,
      message: "Webhook processing failed",
    });
  }
});

// POST /api/payments/initialize
router.post("/initialize", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { orderId } = req.body;

    if (!orderId) {
      res.status(400).json({
        success: false,
        message: "Order ID is required",
      });
      return;
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      res.status(500).json({
        success: false,
        message: "Paystack is not configured",
      });
      return;
    }

    const order = await db.orm.public.Order
      .where({
        id: String(orderId),
        userId,
      })
      .first();

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    if (order.status === "CANCELLED") {
      res.status(400).json({
        success: false,
        message: "Cannot pay for a cancelled order",
      });
      return;
    }

    const payment = await db.orm.public.Payment
      .where({ orderId: order.id })
      .first();

    if (!payment) {
      res.status(404).json({
        success: false,
        message: "Payment record not found",
      });
      return;
    }

    if (payment.status === "SUCCESS") {
      res.status(400).json({
        success: false,
        message: "This order has already been paid",
      });
      return;
    }

    if (payment.status !== "PENDING") {
      res.status(400).json({
        success: false,
        message: "This payment cannot be initialized",
      });
      return;
    }

    const user = await db.orm.public.User
      .where({ id: userId })
      .first();

    if (!user) {
      res.status(404).json({
        success: false,
        message: "Customer account not found",
      });
      return;
    }

    const amountInKobo = Math.round(Number(order.totalAmount) * 100);

    if (
      !Number.isSafeInteger(amountInKobo) ||
      amountInKobo <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order amount",
      });
      return;
    }

    const paystackResponse = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          amount: amountInKobo,
          currency: "NGN",
          reference: payment.reference,
        }),
      },
    );

    const result =
      (await paystackResponse.json()) as PaystackInitializeResponse;

    if (!paystackResponse.ok || !result.status || !result.data) {
      res.status(502).json({
        success: false,
        message: result.message || "Paystack initialization failed",
      });
      return;
    }

    res.json({
      success: true,
      message: "Payment initialized successfully",
      data: {
        authorizationUrl: result.data.authorization_url,
        accessCode: result.data.access_code,
        reference: result.data.reference,
      },
    });
  } catch (error) {
    console.error("Payment initialization error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to initialize payment",
    });
  }
});

// POST /api/payments/verify
router.post("/verify", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { reference } = req.body;

    if (!reference || typeof reference !== "string") {
      res.status(400).json({
        success: false,
        message: "Payment reference is required",
      });
      return;
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      res.status(500).json({
        success: false,
        message: "Paystack is not configured",
      });
      return;
    }

    const payment = await db.orm.public.Payment
      .where({ reference })
      .first();

    if (!payment) {
      res.status(404).json({
        success: false,
        message: "Payment record not found",
      });
      return;
    }

    const order = await db.orm.public.Order
      .where({
        id: payment.orderId,
        userId,
      })
      .first();

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    if (order.status === "CANCELLED") {
      res.status(400).json({
        success: false,
        message: "Cannot verify payment for a cancelled order",
      });
      return;
    }

    if (payment.status === "SUCCESS") {
      res.json({
        success: true,
        message: "Payment has already been verified",
        data: {
          reference: payment.reference,
          paymentStatus: "SUCCESS",
          orderStatus: order.status,
        },
      });
      return;
    }

    if (payment.status !== "PENDING") {
      res.status(400).json({
        success: false,
        message: "This payment cannot be verified",
      });
      return;
    }

    const verification = await verifyPaystackTransaction(reference, secretKey);

    if (!verification.ok) {
      res.status(502).json({
        success: false,
        message: verification.message,
      });
      return;
    }

    const transaction = verification.transaction;
    const expectedAmount = Math.round(Number(payment.amount) * 100);

    if (
      transaction.status !== "success" ||
      transaction.reference !== payment.reference ||
      transaction.amount !== expectedAmount ||
      transaction.currency !== "NGN"
    ) {
      res.status(400).json({
        success: false,
        message:
          "Payment is not successful or transaction details do not match",
      });
      return;
    }

    const paidAt = transaction.paid_at
      ? new Date(transaction.paid_at)
      : new Date();

    if (Number.isNaN(paidAt.getTime())) {
      res.status(400).json({
        success: false,
        message: "Invalid payment date",
      });
      return;
    }

    const processed = await settleSuccessfulPayment(
      payment.id,
      order.id,
      paidAt,
    );

    if (!processed) {
      const latestPayment = await db.orm.public.Payment
        .where({ id: payment.id })
        .first();

      const latestOrder = await db.orm.public.Order
        .where({ id: order.id })
        .first();

      if (latestPayment?.status === "SUCCESS" && latestOrder) {
        res.json({
          success: true,
          message: "Payment has already been verified",
          data: {
            reference: payment.reference,
            paymentStatus: latestPayment.status,
            orderStatus: latestOrder.status,
          },
        });
        return;
      }

      res.status(409).json({
        success: false,
        message: "Payment status changed. Please verify again.",
      });
      return;
    }

    res.json({
      success: true,
      message: "Payment verified successfully",
      data: {
        reference: payment.reference,
        paymentStatus: "SUCCESS",
        orderStatus:
          order.status === "PENDING"
            ? "PROCESSING"
            : order.status,
      },
    });
  } catch (error) {
    console.error("Payment verification error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to verify payment",
    });
  }
});

// POST /api/payments/admin/:id/reconcile
router.post(
  "/admin/:id/reconcile",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const paymentId = String(req.params.id);
      const secretKey = process.env.PAYSTACK_SECRET_KEY;

      if (!secretKey) {
        res.status(500).json({
          success: false,
          message: "Paystack is not configured",
        });
        return;
      }

      const payment = await db.orm.public.Payment
        .where({ id: paymentId })
        .first();

      if (!payment) {
        res.status(404).json({
          success: false,
          message: "Payment not found",
        });
        return;
      }

      if (payment.status !== "PENDING") {
        res.json({
          success: true,
          message: "Payment does not require reconciliation",
          data: { paymentStatus: payment.status },
        });
        return;
      }

      const order = await db.orm.public.Order
        .where({ id: payment.orderId })
        .first();

      if (!order) {
        res.status(404).json({
          success: false,
          message: "Associated order not found",
        });
        return;
      }

      if (order.status !== "PENDING") {
        res.status(409).json({
          success: false,
          message: "Order is not awaiting payment",
        });
        return;
      }

      const verification = await verifyPaystackTransaction(
        payment.reference,
        secretKey,
      );

      if (!verification.ok) {
        res.status(502).json({
          success: false,
          message: verification.message,
        });
        return;
      }

      const transaction = verification.transaction;
      const expectedAmount = Math.round(Number(payment.amount) * 100);

      if (
        transaction.status !== "success" ||
        transaction.reference !== payment.reference ||
        transaction.amount !== expectedAmount ||
        transaction.currency !== "NGN"
      ) {
        res.status(409).json({
          success: false,
          message: "Paystack transaction is not successful or does not match",
        });
        return;
      }

      const paidAt = transaction.paid_at
        ? new Date(transaction.paid_at)
        : new Date();

      if (Number.isNaN(paidAt.getTime())) {
        res.status(502).json({
          success: false,
          message: "Paystack returned an invalid payment date",
        });
        return;
      }

      const processed = await settleSuccessfulPayment(
        payment.id,
        order.id,
        paidAt,
      );

      if (!processed) {
        const latestPayment = await db.orm.public.Payment
          .where({ id: payment.id })
          .first();
        const latestOrder = await db.orm.public.Order
          .where({ id: order.id })
          .first();

        if (latestPayment?.status !== "SUCCESS" || !latestOrder) {
          res.status(409).json({
            success: false,
            message: "Payment or order status changed during reconciliation",
          });
          return;
        }
      } else {
        const authReq = req as AuthRequest;
        await logAdminActivity({
          adminId: authReq.user!.userId,
          action: "RECONCILE",
          resourceType: "PAYMENT",
          resourceId: payment.id,
          description: `Reconciled payment ${payment.reference} as successful`,
          ipAddress: req.ip,
          userAgent: req.get("user-agent") ?? null,
        });
      }

      res.json({
        success: true,
        message: processed
          ? "Payment reconciled successfully"
          : "Payment has already been reconciled",
        data: {
          reference: payment.reference,
          paymentStatus: "SUCCESS",
          orderStatus: "PROCESSING",
        },
      });
    } catch (error) {
      console.error("Payment reconciliation error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to reconcile payment",
      });
    }
  },
);

// POST /api/payments/admin/:id/refunds
router.post(
  "/admin/:id/refunds",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const paymentId = String(req.params.id);
      const idempotencyKey = req.get("Idempotency-Key")?.trim();
      const { amount, reason } = req.body;

      if (
        !idempotencyKey ||
        idempotencyKey.length > 128 ||
        !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)
      ) {
        res.status(400).json({
          success: false,
          message: "A valid Idempotency-Key header is required",
        });
        return;
      }

      const requestedAmount =
        amount === undefined ? undefined : Number(amount);

      if (
        requestedAmount !== undefined &&
        (!Number.isFinite(requestedAmount) ||
          requestedAmount <= 0 ||
          Math.abs(requestedAmount * 100 - Math.round(requestedAmount * 100)) >
            1e-6)
      ) {
        res.status(400).json({
          success: false,
          message: "Refund amount must be a positive amount with at most 2 decimals",
        });
        return;
      }

      if (
        reason !== undefined &&
        (typeof reason !== "string" || reason.trim().length > 500)
      ) {
        res.status(400).json({
          success: false,
          message: "Refund reason must be a string no longer than 500 characters",
        });
        return;
      }

      const secretKey = process.env.PAYSTACK_SECRET_KEY;

      if (!secretKey) {
        res.status(500).json({
          success: false,
          message: "Paystack is not configured",
        });
        return;
      }

      const authReq = req as AuthRequest;
      const reservation = await db.transaction(async (tx) => {
        const payments = await tx.orm.public.Payment
          .where({ id: paymentId })
          .forUpdate()
          .limit(1)
          .all();
        const payment = payments[0];

        if (!payment) {
          return { kind: "not_found" as const };
        }

        const existingRefund = await tx.orm.public.Refund
          .where({ idempotencyKey })
          .first();

        if (existingRefund) {
          return existingRefund.paymentId === payment.id
            ? { kind: "existing" as const, refund: existingRefund }
            : { kind: "key_conflict" as const };
        }

        if (payment.status !== "SUCCESS") {
          return {
            kind: "not_refundable" as const,
            paymentStatus: payment.status,
          };
        }

        const refunds = await tx.orm.public.Refund
          .where({ paymentId: payment.id })
          .all();
        const totalCents = Math.round(Number(payment.amount) * 100);
        const reservedCents = refunds
          .filter((refund) => refund.status !== "FAILED")
          .reduce(
            (total, refund) =>
              total + Math.round(Number(refund.amount) * 100),
            0,
          );
        const remainingCents = totalCents - reservedCents;
        const amountCents =
          requestedAmount === undefined
            ? remainingCents
            : Math.round(requestedAmount * 100);

        if (amountCents <= 0 || amountCents > remainingCents) {
          return {
            kind: "invalid_amount" as const,
            remainingAmount: remainingCents / 100,
          };
        }

        const refund = await tx.orm.public.Refund.create({
          paymentId: payment.id,
          adminId: authReq.user!.userId,
          idempotencyKey,
          amount: (amountCents / 100).toFixed(2),
          status: "PENDING",
          reason: typeof reason === "string" ? reason.trim() || null : null,
        });

        return {
          kind: "reserved" as const,
          payment,
          refund,
          amountCents,
        };
      });

      if (reservation.kind === "not_found") {
        res.status(404).json({
          success: false,
          message: "Payment not found",
        });
        return;
      }

      if (reservation.kind === "key_conflict") {
        res.status(409).json({
          success: false,
          message: "Idempotency-Key has already been used for another payment",
        });
        return;
      }

      if (reservation.kind === "not_refundable") {
        res.status(409).json({
          success: false,
          message: `Payment with status ${reservation.paymentStatus} cannot be refunded`,
        });
        return;
      }

      if (reservation.kind === "invalid_amount") {
        res.status(400).json({
          success: false,
          message: "Refund amount exceeds the remaining refundable amount",
          remainingAmount: reservation.remainingAmount,
        });
        return;
      }

      if (reservation.kind === "existing") {
        res.status(
          reservation.refund.status === "PENDING" ? 202 : 200,
        ).json({
          success: true,
          message: "Refund request already exists",
          data: reservation.refund,
        });
        return;
      }

      const providerResponse = await fetch("https://api.paystack.co/refund", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          transaction: reservation.payment.reference,
          amount: reservation.amountCents,
          merchant_note:
            typeof reason === "string" ? reason.trim() : undefined,
        }),
      });

      let providerResult: PaystackRefundResponse;

      try {
        providerResult =
          (await providerResponse.json()) as PaystackRefundResponse;
      } catch {
        res.status(502).json({
          success: false,
          message: "Paystack returned an invalid refund response; reconcile this refund",
          data: { refundId: reservation.refund.id },
        });
        return;
      }

      if (
        !providerResponse.ok ||
        !providerResult.status ||
        !providerResult.data
      ) {
        const failureReason =
          providerResult.message || "Paystack refund request failed";
        const failedRefund = await db.orm.public.Refund
          .where({ id: reservation.refund.id })
          .update({
            status: "FAILED",
            failureReason,
          });

        if (!failedRefund) {
          throw new Error("Failed to record Paystack refund failure");
        }

        res.status(502).json({
          success: false,
          message: failureReason,
        });
        return;
      }

      if (
        !providerResult.data.id ||
        providerResult.data.amount !== reservation.amountCents
      ) {
        const pendingRefund = await db.orm.public.Refund
          .where({ id: reservation.refund.id })
          .update({
            providerReference: providerResult.data.id
              ? String(providerResult.data.id)
              : null,
            failureReason: "Paystack refund response requires reconciliation",
          });

        if (!pendingRefund) {
          throw new Error("Failed to record Paystack refund response");
        }

        res.status(502).json({
          success: false,
          message: "Paystack refund response requires reconciliation",
          data: { refundId: reservation.refund.id },
        });
        return;
      }

      const providerStatus = providerResult.data.status.toLowerCase();
      const refundStatus =
        providerStatus === "processed"
          ? "PROCESSED"
          : providerStatus === "failed"
            ? "FAILED"
            : "PENDING";
      const updatedRefund = await db.orm.public.Refund
        .where({ id: reservation.refund.id })
        .update({
          status: refundStatus,
          providerReference: String(providerResult.data.id),
          failureReason:
            refundStatus === "FAILED"
              ? providerResult.data.failure_message ?? "Paystack refund failed"
              : null,
        });

      if (!updatedRefund) {
        throw new Error("Failed to record Paystack refund status");
      }

      if (refundStatus === "PROCESSED") {
        await updatePaymentRefundStatus(reservation.payment.id);
      }

      await logAdminActivity({
        adminId: authReq.user!.userId,
        action: "REFUND",
        resourceType: "PAYMENT",
        resourceId: reservation.payment.id,
        description: `Refund ${refundStatus.toLowerCase()} for payment ${reservation.payment.reference}: ${Number(reservation.refund.amount).toFixed(2)}`,
        ipAddress: req.ip,
        userAgent: req.get("user-agent") ?? null,
      });

      res.status(refundStatus === "PROCESSED" ? 201 : 202).json({
        success: true,
        message:
          refundStatus === "PROCESSED"
            ? "Refund processed successfully"
            : "Refund request submitted",
        data: updatedRefund,
      });
    } catch (error) {
      console.error("Create payment refund error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to create refund",
      });
    }
  },
);

// POST /api/payments/admin/refunds/:refundId/reconcile
router.post(
  "/admin/refunds/:refundId/reconcile",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const refundId = String(req.params.refundId);
      const secretKey = process.env.PAYSTACK_SECRET_KEY;

      if (!secretKey) {
        res.status(500).json({
          success: false,
          message: "Paystack is not configured",
        });
        return;
      }

      const refund = await db.orm.public.Refund
        .where({ id: refundId })
        .first();

      if (!refund) {
        res.status(404).json({
          success: false,
          message: "Refund not found",
        });
        return;
      }

      if (refund.status === "PROCESSED" || refund.status === "FAILED") {
        res.json({
          success: true,
          message: "Refund is already in a final state",
          data: refund,
        });
        return;
      }

      if (!refund.providerReference) {
        res.status(409).json({
          success: false,
          message: "Refund has no Paystack reference and requires manual reconciliation",
        });
        return;
      }

      const providerResponse = await fetch(
        `https://api.paystack.co/refund/${encodeURIComponent(refund.providerReference)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
        },
      );

      let providerResult: PaystackRefundResponse;

      try {
        providerResult =
          (await providerResponse.json()) as PaystackRefundResponse;
      } catch {
        res.status(502).json({
          success: false,
          message: "Paystack returned an invalid refund response",
        });
        return;
      }

      if (!providerResponse.ok || !providerResult.status || !providerResult.data) {
        res.status(502).json({
          success: false,
          message: providerResult.message || "Paystack refund lookup failed",
        });
        return;
      }

      if (
        providerResult.data.id &&
        String(providerResult.data.id) !== refund.providerReference
      ) {
        res.status(502).json({
          success: false,
          message: "Paystack refund reference did not match",
        });
        return;
      }

      const expectedAmount = Math.round(Number(refund.amount) * 100);

      if (providerResult.data.amount !== expectedAmount) {
        res.status(409).json({
          success: false,
          message: "Paystack refund amount did not match",
        });
        return;
      }

      const providerStatus = providerResult.data.status.toLowerCase();
      const refundStatus =
        providerStatus === "processed"
          ? "PROCESSED"
          : providerStatus === "failed"
            ? "FAILED"
            : "PENDING";
      const updatedRefund = await db.transaction(async (tx) => {
        const refunds = await tx.orm.public.Refund
          .where({ id: refund.id })
          .forUpdate()
          .limit(1)
          .all();

        if (!refunds[0]) {
          return null;
        }

        return tx.orm.public.Refund.where({ id: refund.id }).update({
          status: refundStatus,
          failureReason:
            refundStatus === "FAILED"
              ? providerResult.data?.failure_message ?? "Paystack refund failed"
              : null,
        });
      });

      if (!updatedRefund) {
        res.status(404).json({
          success: false,
          message: "Refund not found",
        });
        return;
      }

      if (refundStatus === "PROCESSED") {
        await updatePaymentRefundStatus(refund.paymentId);
      }

      const authReq = req as AuthRequest;
      await logAdminActivity({
        adminId: authReq.user!.userId,
        action: "RECONCILE",
        resourceType: "REFUND",
        resourceId: refund.id,
        description: `Reconciled refund ${refund.id} as ${refundStatus.toLowerCase()}`,
        ipAddress: req.ip,
        userAgent: req.get("user-agent") ?? null,
      });

      res.json({
        success: true,
        message: "Refund reconciled successfully",
        data: updatedRefund,
      });
    } catch (error) {
      console.error("Refund reconciliation error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to reconcile refund",
      });
    }
  },
);

// GET /api/payments/admin/all
router.get(
  "/admin/all",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const {
        status,
        provider,
        reference,
        orderId,
      } = req.query;

      let payments = await db.orm.public.Payment.limit(500).all();

      if (status) {
        payments = payments.filter(
          (payment) =>
            payment.status === String(status).toUpperCase(),
        );
      }

      if (provider) {
        payments = payments.filter(
          (payment) =>
            payment.provider === String(provider).toUpperCase(),
        );
      }

      if (reference) {
        payments = payments.filter((payment) =>
          payment.reference
            .toLowerCase()
            .includes(String(reference).toLowerCase()),
        );
      }

      if (orderId) {
        payments = payments.filter(
          (payment) => payment.orderId === String(orderId),
        );
      }

      const paymentDetails = await pool.query<{
        id: string;
        order: Record<string, unknown> | null;
        customer: {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
          phone: string | null;
        } | null;
      }>(
        `
          SELECT
            payment.id,
            to_jsonb(customer_order) AS "order",
            CASE
              WHEN customer.id IS NULL THEN NULL
              ELSE jsonb_build_object(
                'id', customer.id,
                'firstName', customer."firstName",
                'lastName', customer."lastName",
                'email', customer.email,
                'phone', customer.phone
              )
            END AS customer
          FROM "Payment" AS payment
          LEFT JOIN "Order" AS customer_order
            ON customer_order.id = payment."orderId"
          LEFT JOIN "User" AS customer
            ON customer.id = customer_order."userId"
          WHERE payment.id = ANY($1::uuid[])
        `,
        [payments.map((payment) => payment.id)],
      );
      const detailsByPaymentId = new Map(
        paymentDetails.rows.map((details) => [details.id, details]),
      );
      const paymentsWithDetails = payments.map((payment) => {
        const details = detailsByPaymentId.get(payment.id);

        return {
          ...payment,
          order: details?.order ?? null,
          customer: details?.customer ?? null,
        };
      });

      res.json({
        success: true,
        message: "Payments fetched successfully",
        count: paymentsWithDetails.length,
        filters: {
          status: status ?? null,
          provider: provider ?? null,
          reference: reference ?? null,
          orderId: orderId ?? null,
        },
        data: paymentsWithDetails,
      });
    } catch (error) {
      console.error("Fetch payments error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch payments",
      });
    }
  },
);

// GET /api/payments/admin/refunds
router.get(
  "/admin/refunds",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const status = req.query.status
        ? String(req.query.status).toUpperCase()
        : undefined;
      const paymentId = req.query.paymentId
        ? String(req.query.paymentId)
        : undefined;
      let refunds = await db.orm.public.Refund.limit(500).all();

      if (status) {
        refunds = refunds.filter((refund) => refund.status === status);
      }

      if (paymentId) {
        refunds = refunds.filter((refund) => refund.paymentId === paymentId);
      }

      res.json({
        success: true,
        message: "Refunds fetched successfully",
        count: refunds.length,
        filters: {
          status: status ?? null,
          paymentId: paymentId ?? null,
        },
        data: refunds,
      });
    } catch (error) {
      console.error("Fetch refunds error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch refunds",
      });
    }
  },
);

// GET /api/payments/admin/:id
router.get(
  "/admin/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const paymentId = String(req.params.id);

      const payment = await db.orm.public.Payment
        .where({ id: paymentId })
        .first();

      if (!payment) {
        res.status(404).json({
          success: false,
          message: "Payment not found",
        });
        return;
      }

      const order = await db.orm.public.Order
        .where({ id: payment.orderId })
        .first();

      let customer = null;
      const items = order
        ? await db.orm.public.OrderItem
            .where({ orderId: order.id })
            .limit(100)
            .all()
        : [];
      const refunds = await db.orm.public.Refund
        .where({ paymentId: payment.id })
        .limit(100)
        .all();

      if (order) {
        const user = await db.orm.public.User
          .where({ id: order.userId })
          .first();

        if (user) {
          customer = {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phone: user.phone,
          };
        }
      }

      res.json({
        success: true,
        message: "Payment details fetched successfully",
        data: {
          ...payment,
          order,
          customer,
          items,
          refunds,
        },
      });
    } catch (error) {
      console.error("Fetch payment details error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch payment details",
      });
    }
  },
);

export default router;
