
import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";

const router = Router();

const getRequestDetails = (req: AuthRequest) => ({
  adminId: req.user!.userId,
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? null,
});

// GET all active categories
router.get("/", async (_req, res) => {
  try {
    const categories = await db.orm.public.Category
      .where({ isActive: true })
      .limit(20)
      .all();

    res.json({
      success: true,
      message: "Categories fetched successfully",
      count: categories.length,
      data: categories,
    });
  } catch (error) {
    console.error("Categories error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch categories",
    });
  }
});

// POST create a new category
router.post("/", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { name, slug, description, imageUrl, isActive } = req.body;

    if (!name || !slug) {
      return res.status(400).json({
        success: false,
        message: "Category name and slug are required",
      });
    }

    const category = await db.orm.public.Category.create({
      name,
      slug,
      description: description ?? null,
      imageUrl: imageUrl ?? null,
      isActive: isActive ?? true,
    });

    await logAdminActivity({
      ...getRequestDetails(req as AuthRequest),
      action: "CREATE",
      resourceType: "CATEGORY",
      resourceId: category.id,
      description: `Created category: ${category.name} (Slug: ${category.slug})`,
    });

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category,
    });
  } catch (error) {
    console.error("Create category error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create category",
    });
  }
});

// GET a single category by ID
router.get("/:id", async (req, res) => {
  try {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        req.params.id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const categories = await db.orm.public.Category
      .where({
        id: req.params.id,
        isActive: true,
      })
      .limit(1)
      .all();

    const category = categories[0];

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    res.json({
      success: true,
      message: "Category fetched successfully",
      data: category,
    });
  } catch (error) {
    console.error("Single category error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch category",
    });
  }
});

// PUT update an existing category
router.put("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        req.params.id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    if (!req.body || typeof req.body !== "object") {
      return res.status(400).json({
        success: false,
        message: "Please provide category details to update",
      });
    }

    const { name, slug, description, imageUrl, isActive } = req.body;

    const updateData = {
      ...(name !== undefined && { name }),
      ...(slug !== undefined && { slug }),
      ...(description !== undefined && { description }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(isActive !== undefined && { isActive }),
    };

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No category details provided for update",
      });
    }

    const categories = await db.orm.public.Category
      .where({ id: req.params.id, isActive: true })
      .limit(1)
      .all();

    const existingCategory = categories[0];

    if (!existingCategory) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const category = await db.orm.public.Category
      .where({ id: req.params.id })
      .update(updateData);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    await logAdminActivity({
      ...getRequestDetails(req as AuthRequest),
      action: isActive === false ? "DEACTIVATE" : "UPDATE",
      resourceType: "CATEGORY",
      resourceId: req.params.id,
      description:
        isActive === false
          ? `Deactivated category: ${existingCategory.name}`
          : `Updated category: ${category.name}`,
    });

    res.json({
      success: true,
      message: "Category updated successfully",
      data: category,
    });
  } catch (error) {
    console.error("Update category error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update category",
    });
  }
});

// DELETE (soft delete) a category
router.delete("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        req.params.id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const categories = await db.orm.public.Category
      .where({ id: req.params.id, isActive: true })
      .limit(1)
      .all();

    const category = categories[0];

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const products = await db.orm.public.Product
      .where({ categoryId: req.params.id })
      .limit(1)
      .all();

    if (products.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot deactivate a category that has products. Move or deactivate its products first.",
      });
    }

    await db.orm.public.Category
      .where({ id: req.params.id })
      .update({ isActive: false });

    await logAdminActivity({
      ...getRequestDetails(req as AuthRequest),
      action: "DEACTIVATE",
      resourceType: "CATEGORY",
      resourceId: req.params.id,
      description: `Deactivated category: ${category.name} (Slug: ${category.slug})`,
    });

    res.json({
      success: true,
      message: "Category deactivated successfully",
    });
  } catch (error) {
    console.error("Delete category error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to deactivate category",
    });
  }
});

export default router;
