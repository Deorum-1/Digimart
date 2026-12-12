import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";

const router = Router();

router.post("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const { category, subject, description, priority } = req.body;
    if (
      typeof category !== "string" ||
      !category.trim() ||
      typeof subject !== "string" ||
      !subject.trim() ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Category, subject and description are required",
      });
      return;
    }

    const ticket = await db.orm.public.SupportTicket.create({
      customerId: authReq.user!.userId,
      category: category.trim(),
      subject: subject.trim(),
      description: description.trim(),
      priority:
        priority === "LOW" || priority === "HIGH" || priority === "URGENT"
          ? priority
          : "MEDIUM",
    });
    res.status(201).json({
      success: true,
      message: "Support ticket created",
      data: ticket,
    });
  } catch (error) {
    console.error("Create support ticket error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create support ticket",
    });
  }
});

router.get("/mine", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const tickets = await db.orm.public.SupportTicket
      .where({ customerId: authReq.user!.userId })
      .all();
    res.json({
      success: true,
      message: "Support tickets fetched",
      data: tickets,
    });
  } catch (error) {
    console.error("Fetch support tickets error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch support tickets",
    });
  }
});

router.get("/admin/all", authenticate, authorize("ADMIN"), async (_req, res) => {
  try {
    const tickets = await db.orm.public.SupportTicket.all();
    res.json({
      success: true,
      message: "Support tickets fetched",
      data: tickets,
    });
  } catch (error) {
    console.error("Fetch admin support tickets error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch support tickets",
    });
  }
});

router.patch("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const ticket = await db.orm.public.SupportTicket
      .where({ id: req.params.id })
      .first();
    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support ticket not found",
      });
      return;
    }

    const { status, priority, assignedAdminId } = req.body;
    if (
      status !== undefined &&
      !["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"].includes(status)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid support ticket status",
      });
      return;
    }
    if (
      priority !== undefined &&
      !["LOW", "MEDIUM", "HIGH", "URGENT"].includes(priority)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid support ticket priority",
      });
      return;
    }

    const updated = await db.orm.public.SupportTicket
      .where({ id: req.params.id })
      .update({
        ...(status !== undefined && { status }),
        ...(priority !== undefined && { priority }),
        ...(typeof assignedAdminId === "string"
          ? { assignedAdminId }
          : {}),
      });
    res.json({
      success: true,
      message: "Support ticket updated",
      data: updated,
    });
  } catch (error) {
    console.error("Update support ticket error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update support ticket",
    });
  }
});

router.post("/:id/messages", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const ticket = await db.orm.public.SupportTicket
      .where({ id: req.params.id })
      .first();
    if (!ticket) {
      res.status(404).json({
        success: false,
        message: "Support ticket not found",
      });
      return;
    }
    if (
      authReq.user!.role !== "ADMIN" &&
      ticket.customerId !== authReq.user!.userId
    ) {
      res.status(403).json({
        success: false,
        message: "You cannot access this support ticket",
      });
      return;
    }

    const { message } = req.body;
    if (typeof message !== "string" || !message.trim()) {
      res.status(400).json({
        success: false,
        message: "Message is required",
      });
      return;
    }
    const created = await db.orm.public.SupportTicketMessage.create({
      ticketId: ticket.id,
      authorId: authReq.user!.userId,
      message: message.trim(),
      isInternal:
        authReq.user!.role === "ADMIN" &&
        req.body.isInternal === true,
    });
    res.status(201).json({
      success: true,
      message: "Support message added",
      data: created,
    });
  } catch (error) {
    console.error("Create support message error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create support message",
    });
  }
});

router.post("/:id/attachments", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const ticket = await db.orm.public.SupportTicket
      .where({ id: req.params.id })
      .first();
    if (!ticket) {
      res.status(404).json({ success: false, message: "Support ticket not found" });
      return;
    }
    if (
      authReq.user!.role !== "ADMIN" &&
      ticket.customerId !== authReq.user!.userId
    ) {
      res.status(403).json({
        success: false,
        message: "You cannot attach files to this support ticket",
      });
      return;
    }

    const { fileName, mimeType, sizeBytes, storageUrl } = req.body;
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
      "text/plain",
    ];
    if (
      typeof fileName !== "string" ||
      !fileName.trim() ||
      typeof mimeType !== "string" ||
      !allowedTypes.includes(mimeType) ||
      !Number.isInteger(sizeBytes) ||
      sizeBytes <= 0 ||
      sizeBytes > 10 * 1024 * 1024 ||
      typeof storageUrl !== "string" ||
      !/^https?:\/\//i.test(storageUrl)
    ) {
      res.status(400).json({
        success: false,
        message: "Attachment must be an allowed 10 MB-or-smaller file with HTTPS/HTTP storage URL",
      });
      return;
    }

    const attachment = await db.orm.public.SupportTicketAttachment.create({
      ticketId: ticket.id,
      uploaderId: authReq.user!.userId,
      fileName: fileName.trim(),
      mimeType,
      sizeBytes,
      storageUrl,
      isPrivate: true,
    });
    res.status(201).json({
      success: true,
      message: "Support attachment registered",
      data: attachment,
    });
  } catch (error) {
    console.error("Register support attachment error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to register support attachment",
    });
  }
});

router.get("/:id/attachments", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const ticket = await db.orm.public.SupportTicket
      .where({ id: req.params.id })
      .first();
    if (!ticket) {
      res.status(404).json({ success: false, message: "Support ticket not found" });
      return;
    }
    if (
      authReq.user!.role !== "ADMIN" &&
      ticket.customerId !== authReq.user!.userId
    ) {
      res.status(403).json({
        success: false,
        message: "You cannot access this support ticket",
      });
      return;
    }
    const attachments = await db.orm.public.SupportTicketAttachment
      .where({ ticketId: ticket.id })
      .all();
    res.json({
      success: true,
      message: "Support attachments fetched",
      data: attachments,
    });
  } catch (error) {
    console.error("Fetch support attachments error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch support attachments",
    });
  }
});

export default router;
