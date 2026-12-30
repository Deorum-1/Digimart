import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import multer from "multer";
import { createHash } from "node:crypto";
import { privateFileStorage } from "../services/file-storage.js";
import { scanForMalware } from "../services/malware-scanner.js";

const router = Router();

// Short human-friendly ticket number (e.g. 12424). Random 5-digit with a
// uniqueness check; the column is unique so a collision is retried.
const TICKET_NUMBER_MIN = 10000;
const TICKET_NUMBER_MAX = 99999;

async function allocateTicketNumber(): Promise<number> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate =
      TICKET_NUMBER_MIN +
      Math.floor(Math.random() * (TICKET_NUMBER_MAX - TICKET_NUMBER_MIN + 1));
    const existing = await db.orm.public.SupportTicket
      .where({ ticketNumber: candidate })
      .first();
    if (!existing) {
      return candidate;
    }
  }
  return TICKET_NUMBER_MIN + Math.floor(Math.random() * (TICKET_NUMBER_MAX - TICKET_NUMBER_MIN + 1));
}

const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
      "text/plain",
    ]);
    if (allowedTypes.has(file.mimetype)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
});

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
      ticketNumber: await allocateTicketNumber(),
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

router.get("/:id/messages", authenticate, async (req, res) => {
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

    const ticketMessages = await db.orm.public.SupportTicketMessage
      .where({ ticketId: ticket.id })
      .all();
    const messages = authReq.user!.role === "ADMIN"
      ? ticketMessages
      : ticketMessages.filter((message) => !message.isInternal);
    messages.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    res.json({
      success: true,
      message: "Support messages fetched",
      data: messages,
    });
  } catch (error) {
    console.error("Fetch support messages error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch support messages",
    });
  }
});

router.post(
  "/:id/attachments",
  authenticate,
  attachmentUpload.single("file"),
  async (req, res) => {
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

    const file = req.file;
    if (!file) {
      res.status(400).json({
        success: false,
        message: "A file attachment is required",
      });
      return;
    }

    const checksum = createHash("sha256").update(file.buffer).digest("hex");
    let scanStatus = "CLEAN";
    let scanResult = "CLEAN";
    try {
      const scan = await scanForMalware(file.buffer);
      scanStatus = scan.clean ? "CLEAN" : "INFECTED";
      scanResult = scan.result;
    } catch (error) {
      scanStatus = "SCAN_FAILED";
      scanResult =
        error instanceof Error ? error.message : "MALWARE_SCAN_FAILED";
    }

    if (scanStatus !== "CLEAN") {
      res.status(scanStatus === "INFECTED" ? 422 : 503).json({
        success: false,
        code: "ATTACHMENT_SCAN_REJECTED",
        message:
          scanStatus === "INFECTED"
            ? "Attachment failed malware scanning"
            : "Malware scanner unavailable",
      });
      return;
    }

    const stored = await privateFileStorage.store(
      ticket.id,
      file.originalname,
      file.mimetype,
      file.buffer,
    );
    const attachment = await db.orm.public.SupportTicketAttachment.create({
      ticketId: ticket.id,
      uploaderId: authReq.user!.userId,
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storageUrl: stored.storageUrl,
      isPrivate: true,
      checksumSha256: checksum,
      scanStatus,
      scanResult,
    });
    res.status(201).json({
      success: true,
      message: "Support attachment uploaded and scanned",
      data: attachment,
    });
  } catch (error) {
    const multerError = error as Error;
    if (
      multerError.message === "UNSUPPORTED_ATTACHMENT_TYPE"
    ) {
      res.status(400).json({
        success: false,
        message: "Attachment type is not allowed",
      });
      return;
    }
    console.error("Upload support attachment error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to upload support attachment",
    });
  }
  },
);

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

router.get("/attachments/:attachmentId/download", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const attachment = await db.orm.public.SupportTicketAttachment
      .where({ id: req.params.attachmentId })
      .first();
    if (!attachment) {
      res.status(404).json({ success: false, message: "Attachment not found" });
      return;
    }
    if (attachment.scanStatus !== "CLEAN") {
      res.status(409).json({
        success: false,
        message: "Attachment is not available for download",
      });
      return;
    }
    const ticket = await db.orm.public.SupportTicket
      .where({ id: attachment.ticketId })
      .first();
    if (
      !ticket ||
      (authReq.user!.role !== "ADMIN" &&
        ticket.customerId !== authReq.user!.userId)
    ) {
      res.status(403).json({
        success: false,
        message: "You cannot download this attachment",
      });
      return;
    }

    const storageKey = attachment.storageUrl
      .replace("/api/support/attachments/", "");
    const buffer = await privateFileStorage.read(storageKey);
    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${attachment.fileName.replace(/["\r\n]/g, "_")}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(buffer);
  } catch (error) {
    console.error("Download attachment error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to download attachment",
    });
  }
});

export default router;
