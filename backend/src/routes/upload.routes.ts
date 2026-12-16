import { Router } from "express";
import multer from "multer";
import { del, put } from "@vercel/blob";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

const router = Router();

const ALLOWED_IMAGE_TYPES = /^image\/(png|jpe?g|webp|gif|avif|svg\+xml)$/;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (png, jpg, webp, gif, avif, svg) are allowed"));
    }
  },
});

// POST /api/uploads — multipart form field "file".
// Uploads an image to Vercel Blob and returns its public URL, to be stored
// in the imageUrl column of the relevant record.
router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  upload.single("file"),
  async (req, res) => {
    if (!process.env["BLOB_READ_WRITE_TOKEN"]) {
      res.status(500).json({
        success: false,
        message: "Image storage is not configured: missing BLOB_READ_WRITE_TOKEN",
      });
      return;
    }
    if (!req.file) {
      res.status(400).json({ success: false, message: "No file uploaded" });
      return;
    }

    const safeName = req.file.originalname
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "-")
      .slice(-80);
    const pathname = `images/${Date.now()}-${safeName}`;

    try {
      const blob = await put(pathname, req.file.buffer, {
        access: "public",
        contentType: req.file.mimetype,
        addRandomSuffix: true,
        token: process.env["BLOB_READ_WRITE_TOKEN"],
      });
      res.status(201).json({
        success: true,
        data: { url: blob.url, pathname: blob.pathname },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Image upload failed",
      });
    }
  },
);

// DELETE /api/uploads — removes an uploaded image that was never attached to a
// record (e.g. the catalog save was rejected), so it is not left public.
router.delete(
  "/",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    if (!process.env["BLOB_READ_WRITE_TOKEN"]) {
      res.status(500).json({
        success: false,
        message: "Image storage is not configured: missing BLOB_READ_WRITE_TOKEN",
      });
      return;
    }
    const rawUrl = typeof req.body?.url === "string" ? req.body.url : "";
    if (!rawUrl) {
      res.status(400).json({ success: false, message: "Image URL is required" });
      return;
    }
    try {
      await del(rawUrl, { token: process.env["BLOB_READ_WRITE_TOKEN"] });
      res.json({ success: true, message: "Image deleted" });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Image delete failed",
      });
    }
  },
);

export default router;
