
import { Router } from "express";
import { Pool } from "pg";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";

const router = Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});

const getRequestDetails = (req: AuthRequest) => ({
  adminId: req.user!.userId,
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? null,
});

// GET all active categories with direct product counts.
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT c.*,
             COALESCE(p."productCount", 0)::int AS "productCount"
      FROM "Category" c
      LEFT JOIN (
        SELECT "categoryId", COUNT(*)::int AS "productCount"
        FROM "Product"
        WHERE "isActive" = true
        GROUP BY "categoryId"
      ) p ON p."categoryId" = c.id
      WHERE c."isActive" = true
      ORDER BY c."sortOrder" ASC, c.name ASC
    `);
    const categories = result.rows.map((row) => ({
      ...row,
      productCount: Number(row.productCount ?? 0),
    }));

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
    const { name, slug, description, imageUrl, isActive, parentId, sortOrder } = req.body;

    if (!name || !slug) {
      return res.status(400).json({
        success: false,
        message: "Category name and slug are required",
      });
    }

    if (parentId !== undefined) {
      if (typeof parentId !== "string") {
        return res.status(400).json({
          success: false,
          message: "Parent category ID must be a string",
        });
      }
      const parent = await db.orm.public.Category.where({ id: parentId }).first();
      if (!parent) {
        return res.status(404).json({
          success: false,
          message: "Parent category not found",
        });
      }
    }

    if (
      sortOrder !== undefined &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Category sort order must be a non-negative integer",
      });
    }

    const category = await db.orm.public.Category.create({
      name,
      slug,
      description: description ?? null,
      imageUrl: imageUrl ?? null,
      isActive: isActive ?? true,
      parentId: parentId ?? null,
      sortOrder: sortOrder ?? 0,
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

    const { name, slug, description, imageUrl, isActive, parentId, sortOrder } = req.body;

    if (parentId === req.params.id) {
      return res.status(400).json({
        success: false,
        message: "A category cannot be its own parent",
      });
    }

    if (parentId !== undefined && parentId !== null) {
      if (typeof parentId !== "string") {
        return res.status(400).json({
          success: false,
          message: "Parent category ID must be a string",
        });
      }
      const parent = await db.orm.public.Category.where({ id: parentId }).first();
      if (!parent) {
        return res.status(404).json({
          success: false,
          message: "Parent category not found",
        });
      }

      let ancestorId: string | null = parent.parentId;
      const visited = new Set<string>([parentId]);
      while (ancestorId) {
        if (ancestorId === req.params.id) {
          return res.status(400).json({
            success: false,
            message: "Category hierarchy cannot contain a cycle",
          });
        }
        if (visited.has(ancestorId)) break;
        visited.add(ancestorId);
        const ancestor = await db.orm.public.Category
          .where({ id: ancestorId })
          .first();
        ancestorId = ancestor?.parentId ?? null;
      }
    }

    if (
      sortOrder !== undefined &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Category sort order must be a non-negative integer",
      });
    }

    const updateData = {
      ...(name !== undefined && { name }),
      ...(slug !== undefined && { slug }),
      ...(description !== undefined && { description }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(isActive !== undefined && { isActive }),
      ...(parentId !== undefined && { parentId }),
      ...(sortOrder !== undefined && { sortOrder }),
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

    const children = await db.orm.public.Category
      .where({ parentId: req.params.id })
      .limit(1)
      .all();
    if (children.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot deactivate a category that has child categories",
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
