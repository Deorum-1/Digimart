import { Router } from "express";
import { authenticate, authorize, type AuthRequest } from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";

const router = Router();

const activityDetails = (req: AuthRequest) => ({
  adminId: req.user!.userId,
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? null,
});

router.get("/", async (_req, res) => {
  try {
    const manufacturers = await db.orm.public.Manufacturer
      .where({ isActive: true })
      .limit(100)
      .all();
    res.json({
      success: true,
      message: "Manufacturers fetched successfully",
      data: manufacturers,
    });
  } catch (error) {
    console.error("Fetch manufacturers error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch manufacturers",
    });
  }
});

router.post("/", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const {
      name,
      slug,
      description,
      logoUrl,
      websiteUrl,
      supportEmail,
      supportPhone,
      isActive,
    } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof slug !== "string" ||
      !slug.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Manufacturer name and slug are required",
      });
      return;
    }

    const manufacturer = await db.orm.public.Manufacturer.create({
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      description: description ?? null,
      logoUrl: logoUrl ?? null,
      websiteUrl: websiteUrl ?? null,
      supportEmail: supportEmail ?? null,
      supportPhone: supportPhone ?? null,
      isActive: isActive ?? true,
    });

    await logAdminActivity({
      ...activityDetails(req as AuthRequest),
      action: "CREATE",
      resourceType: "MANUFACTURER",
      resourceId: manufacturer.id,
      description: `Created manufacturer: ${manufacturer.name}`,
    });

    res.status(201).json({
      success: true,
      message: "Manufacturer created successfully",
      data: manufacturer,
    });
  } catch (error) {
    console.error("Create manufacturer error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create manufacturer",
    });
  }
});

router.put("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const existing = await db.orm.public.Manufacturer
      .where({ id: req.params.id })
      .first();
    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Manufacturer not found",
      });
      return;
    }

    const updateData = {
      ...(typeof req.body.name === "string" && { name: req.body.name.trim() }),
      ...(typeof req.body.slug === "string" && {
        slug: req.body.slug.trim().toLowerCase(),
      }),
      ...(req.body.description !== undefined && { description: req.body.description }),
      ...(req.body.logoUrl !== undefined && { logoUrl: req.body.logoUrl }),
      ...(req.body.websiteUrl !== undefined && { websiteUrl: req.body.websiteUrl }),
      ...(req.body.supportEmail !== undefined && { supportEmail: req.body.supportEmail }),
      ...(req.body.supportPhone !== undefined && { supportPhone: req.body.supportPhone }),
      ...(typeof req.body.isActive === "boolean" && { isActive: req.body.isActive }),
    };
    if (Object.keys(updateData).length === 0) {
      res.status(400).json({
        success: false,
        message: "No manufacturer details provided for update",
      });
      return;
    }

    const manufacturer = await db.orm.public.Manufacturer
      .where({ id: req.params.id })
      .update(updateData);
    await logAdminActivity({
      ...activityDetails(req as AuthRequest),
      action: "UPDATE",
      resourceType: "MANUFACTURER",
      resourceId: req.params.id,
      description: `Updated manufacturer: ${existing.name}`,
    });
    res.json({
      success: true,
      message: "Manufacturer updated successfully",
      data: manufacturer,
    });
  } catch (error) {
    console.error("Update manufacturer error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update manufacturer",
    });
  }
});

router.delete("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const existing = await db.orm.public.Manufacturer
      .where({ id: req.params.id })
      .first();
    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Manufacturer not found",
      });
      return;
    }

    const product = await db.orm.public.Product
      .where({ manufacturerId: req.params.id })
      .first();
    if (product) {
      res.status(409).json({
        success: false,
        message: "Cannot deactivate a manufacturer that has products",
      });
      return;
    }

    await db.orm.public.Manufacturer
      .where({ id: req.params.id })
      .update({ isActive: false });
    await logAdminActivity({
      ...activityDetails(req as AuthRequest),
      action: "DEACTIVATE",
      resourceType: "MANUFACTURER",
      resourceId: req.params.id,
      description: `Deactivated manufacturer: ${existing.name}`,
    });
    res.json({
      success: true,
      message: "Manufacturer deactivated successfully",
    });
  } catch (error) {
    console.error("Deactivate manufacturer error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to deactivate manufacturer",
    });
  }
});

export default router;
