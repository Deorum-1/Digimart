
import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { db } from "../prisma/db.js";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";

const router = Router();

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
    const signatureHeader = req.headers["paystack-signature"];

    if (typeof signatureHeader !== "string") {
      res.status(401).json({
        success: false,
        message: "Missing Paystack signature",
      });
      return;
    }

    const parts = signatureHeader.split(",");
    let timestamp: string | undefined;
    const signatures: string[] = [];

    for (const part of parts) {
      const [key, ...valueParts] = part.trim().split("=");
      const value = valueParts.join("=");

      if (key === "t") {
        timestamp = value;
      }

      if (key === "v1") {
        const separator = value.indexOf(":");

        if (separator !== -1) {
          signatures.push(value.slice(separator + 1));
        }
      }
    }

    if (
      !timestamp ||
      !/^\d+$/.test(timestamp) ||
      signatures.length === 0
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid Paystack signature format",
      });
      return;
    }

    const webhookTime = Number(timestamp);
    const currentTime = Math.floor(Date.now() / 1000);

    if (
      !Number.isSafeInteger(webhookTime) ||
      Math.abs(currentTime - webhookTime) > 300
    ) {
      res.status(401).json({
        success: false,
        message: "Webhook timestamp expired",
      });
      return;
    }

    const expectedSignature = createHmac("sha512", webhookSecret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest();

    const isValid = signatures.some((signature) => {
      if (!/^[a-f0-9]{128}$/i.test(signature)) {
        return false;
      }

      return timingSafeEqual(
        expectedSignature,
        Buffer.from(signature, "hex"),
      );
    });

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

    const processed = await db.transaction(async (tx) => {
      const updatedPayment = await tx.orm.public.Payment
        .where({
          id: payment.id,
          status: "PENDING",
        })
        .update({
          status: "SUCCESS",
          paidAt,
        });

      if (!updatedPayment) {
        return false;
      }

      await tx.orm.public.Order
        .where({
          id: order.id,
          status: "PENDING",
        })
        .update({
          status: "PROCESSING",
        });

      return true;
    });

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

    const paystackResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
      },
    );

    const result =
      (await paystackResponse.json()) as PaystackVerifyResponse;

    if (!paystackResponse.ok || !result.status || !result.data) {
      res.status(502).json({
        success: false,
        message: result.message || "Paystack verification failed",
      });
      return;
    }

    const transaction = result.data;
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

    const processed = await db.transaction(async (tx) => {
      const updatedPayment = await tx.orm.public.Payment
        .where({
          id: payment.id,
          status: "PENDING",
        })
        .update({
          status: "SUCCESS",
          paidAt,
        });

      if (!updatedPayment) {
        return false;
      }

      await tx.orm.public.Order
        .where({
          id: order.id,
          status: "PENDING",
        })
        .update({
          status: "PROCESSING",
        });

      return true;
    });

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

// GET /api/payments/admin/all
router.get(
  "/admin/all",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const payments = await db.orm.public.Payment.all();

      res.json({
        success: true,
        message: "Payments fetched successfully",
        count: payments.length,
        data: payments,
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

export default router;
