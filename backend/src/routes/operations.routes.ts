import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";

const router = Router();

router.get("/notifications", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const notifications = await db.orm.public.Notification
      .where({ userId: authReq.user!.userId })
      .limit(100)
      .all();
    res.json({
      success: true,
      message: "Notifications fetched",
      data: notifications,
    });
  } catch (error) {
    console.error("Fetch notifications error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch notifications" });
  }
});

router.get("/notifications/unread-count", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const notifications = await db.orm.public.Notification
      .where({ userId: authReq.user!.userId })
      .limit(1000)
      .all();
    res.json({
      success: true,
      message: "Unread notification count fetched",
      data: { unreadCount: notifications.filter((n) => !n.readAt).length },
    });
  } catch (error) {
    console.error("Fetch unread notification count error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch unread count" });
  }
});

router.patch("/notifications/read-all", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const unread = await db.orm.public.Notification
      .where({ userId: authReq.user!.userId })
      .limit(1000)
      .all();
    const now = new Date();
    for (const notification of unread) {
      if (!notification.readAt) {
        await db.orm.public.Notification
          .where({ id: notification.id })
          .update({ readAt: now });
      }
    }
    res.json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Mark all notifications read error:", error);
    res.status(500).json({ success: false, message: "Failed to mark notifications read" });
  }
});

router.patch("/notifications/:id/read", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const notification = await db.orm.public.Notification
      .where({ id: req.params.id, userId: authReq.user!.userId })
      .first();
    if (!notification) {
      res.status(404).json({ success: false, message: "Notification not found" });
      return;
    }
    const updated = await db.orm.public.Notification
      .where({ id: notification.id })
      .update({ readAt: new Date() });
    res.json({
      success: true,
      message: "Notification marked as read",
      data: updated,
    });
  } catch (error) {
    console.error("Read notification error:", error);
    res.status(500).json({ success: false, message: "Failed to update notification" });
  }
});

router.post("/enquiries", async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof subject !== "string" ||
      !subject.trim() ||
      typeof message !== "string" ||
      !message.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Name, valid email, subject and message are required",
      });
      return;
    }
    const enquiry = await db.orm.public.ContactEnquiry.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: typeof phone === "string" ? phone.trim() : null,
      subject: subject.trim(),
      message: message.trim(),
      status: "NEW",
    });
    res.status(201).json({
      success: true,
      message: "Contact enquiry submitted",
      data: { id: enquiry.id },
    });
  } catch (error) {
    console.error("Create contact enquiry error:", error);
    res.status(500).json({ success: false, message: "Failed to submit enquiry" });
  }
});

router.get("/enquiries", authenticate, authorize("ADMIN"), async (_req, res) => {
  try {
    const enquiries = await db.orm.public.ContactEnquiry.limit(200).all();
    res.json({
      success: true,
      message: "Contact enquiries fetched",
      data: enquiries,
    });
  } catch (error) {
    console.error("Fetch contact enquiries error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch enquiries" });
  }
});

router.get("/analytics", authenticate, authorize("ADMIN"), async (_req, res) => {
  try {
    const [orders, customers, products, payments, lowStockProducts, alerts, tickets] =
      await Promise.all([
        db.orm.public.Order.limit(5000).all(),
        db.orm.public.User.limit(5000).all(),
        db.orm.public.Product.limit(5000).all(),
        db.orm.public.Payment.limit(5000).all(),
        db.orm.public.Product.limit(5000).all(),
        db.orm.public.OperationalAlert.limit(500).all(),
        db.orm.public.SupportTicket.limit(500).all(),
      ]);
    const successfulPayments = payments.filter((payment) =>
      payment.status === "SUCCESS" || payment.status === "REFUNDED",
    );
    const revenue = successfulPayments.reduce(
      (total, payment) => total + Number(payment.amount),
      0,
    );
    res.json({
      success: true,
      message: "Admin analytics fetched",
      data: {
        orderCount: orders.length,
        customerCount: customers.filter((customer) => customer.role === "CUSTOMER").length,
        productCount: products.length,
        activeProductCount: products.filter((product) => product.isActive).length,
        revenue,
        lowStockProductCount: lowStockProducts.filter((product) =>
          product.isActive && product.stock <= product.lowStockThreshold,
        ).length,
        openAlertCount: alerts.filter((alert) => alert.status === "OPEN").length,
        openTicketCount: tickets.filter((ticket) =>
          ["OPEN", "IN_PROGRESS", "WAITING"].includes(ticket.status),
        ).length,
      },
    });
  } catch (error) {
    console.error("Fetch analytics error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch analytics" });
  }
});

router.post("/jobs", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { jobType, payload, scheduledAt, maxAttempts } = req.body;
    if (typeof jobType !== "string" || !jobType.trim()) {
      res.status(400).json({ success: false, message: "Job type is required" });
      return;
    }
    const scheduledDate = scheduledAt ? new Date(scheduledAt) : new Date();
    if (Number.isNaN(scheduledDate.getTime())) {
      res.status(400).json({ success: false, message: "Scheduled date is invalid" });
      return;
    }
    if (maxAttempts !== undefined &&
        (!Number.isInteger(maxAttempts) || maxAttempts < 1)) {
      res.status(400).json({
        success: false,
        message: "Maximum attempts must be a positive integer",
      });
      return;
    }
    const job = await db.orm.public.AutomationJob.create({
      jobType: jobType.trim(),
      status: "PENDING",
      payload: payload ?? null,
      attempts: 0,
      maxAttempts: maxAttempts ?? 3,
      scheduledAt: scheduledDate,
    });
    res.status(201).json({
      success: true,
      message: "Automation job scheduled",
      data: job,
    });
  } catch (error) {
    console.error("Schedule automation job error:", error);
    res.status(500).json({ success: false, message: "Failed to schedule automation job" });
  }
});

router.get("/jobs", authenticate, authorize("ADMIN"), async (_req, res) => {
  try {
    const jobs = await db.orm.public.AutomationJob.limit(200).all();
    res.json({
      success: true,
      message: "Automation jobs fetched",
      data: jobs,
    });
  } catch (error) {
    console.error("Fetch automation jobs error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch automation jobs" });
  }
});

router.post("/jobs/:id/retry", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const job = await db.orm.public.AutomationJob
      .where({ id: req.params.id })
      .first();
    if (!job) {
      res.status(404).json({ success: false, message: "Automation job not found" });
      return;
    }
    if (job.status !== "FAILED") {
      res.status(409).json({
        success: false,
        message: "Only failed jobs can be retried",
      });
      return;
    }
    if (job.attempts >= job.maxAttempts) {
      res.status(409).json({
        success: false,
        message: "Automation job has exhausted retry attempts",
      });
      return;
    }
    const updated = await db.orm.public.AutomationJob
      .where({ id: job.id })
      .update({
        status: "PENDING",
        scheduledAt: new Date(),
        lastError: null,
      });
    res.json({
      success: true,
      message: "Automation job queued for retry",
      data: updated,
    });
  } catch (error) {
    console.error("Retry automation job error:", error);
    res.status(500).json({ success: false, message: "Failed to retry automation job" });
  }
});

export default router;
