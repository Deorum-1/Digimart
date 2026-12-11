import { Router } from "express";
import { db } from "../prisma/db.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

const router = Router();

// GET all active products
router.get("/", async (_req, res) => {
  try {
    const products = await db.orm.public.Product.where({ isActive: true })
      .limit(20)
      .all();

    res.json({
      success: true,
      message: "Products fetched successfully",
      count: products.length,
      data: products,
    });
  } catch (error) {
    console.error("Products error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch products",
    });
  }
});

// POST create a new product
router.post("/", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
  
    const {
      categoryId,
      name,
      slug,
      sku,
      brand,
      description,
      price,
      stock,
      imageUrl,
      isActive,
    } = req.body;

    // Validate required fields
    if (
      !categoryId ||
      !name ||
      !slug ||
      !sku ||
      !brand ||
      price === undefined ||
      price === null
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required product fields",
      });
    }

    // Validate price
    if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be a valid positive number",
      });
    }

    // Validate stock
    if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) {
      return res.status(400).json({
        success: false,
        message: "Stock must be a non-negative integer",
      });
    }

    const product = await db.orm.public.Product.create({
      categoryId,
      name,
      slug,
      sku,
      brand,
      description: description ?? null,
      price: Number(price).toFixed(2),
      stock: stock ?? 0,
      imageUrl: imageUrl ?? null,
      isActive: isActive ?? true,
    });

    res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error) {
    console.error("Create product error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create product",
    });
  }
});


// PUT update an existing product
router.put("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    // Validate product ID
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        req.params.id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    if (!req.body || typeof req.body !== "object") {
      return res.status(400).json({
        success: false,
        message: "Please provide product details to update",
      });
    }

    const {
      categoryId,
      name,
      slug,
      sku,
      brand,
      description,
      price,
      stock,
      imageUrl,
      isActive,
    } = req.body;

    // Validate price if provided
    if (
      price !== undefined &&
      (!Number.isFinite(Number(price)) || Number(price) <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Price must be a valid positive number",
      });
    }

    // Validate stock if provided
    if (
      stock !== undefined &&
      (!Number.isInteger(stock) || stock < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Stock must be a non-negative integer",
      });
    }

    // Build update object using only supplied fields
    const updateData = {
      ...(categoryId !== undefined && { categoryId }),
      ...(name !== undefined && { name }),
      ...(slug !== undefined && { slug }),
      ...(sku !== undefined && { sku }),
      ...(brand !== undefined && { brand }),
      ...(description !== undefined && { description }),
      ...(price !== undefined ? { price: Number(price).toFixed(2) } : undefined),
      ...(stock !== undefined && { stock }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(isActive !== undefined && { isActive }),
    };

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No product details provided for update",
      });
    }

    const product = await db.orm.public.Product
      .where({ id: req.params.id })
      .update(updateData);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.json({
      success: true,
      message: "Product updated successfully",
      data: product,
    });
  } catch (error) {
    console.error("Update product error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update product",
    });
  }
});


// DELETE (soft delete) a product
router.delete("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    // Validate product ID
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        req.params.id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    // Find the product
    const products = await db.orm.public.Product
      .where({ id: req.params.id, isActive: true })
      .limit(1)
      .all();

    const product = products[0];

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // Deactivate the product instead of permanently deleting it
    await db.orm.public.Product
      .where({ id: req.params.id })
      .update({ isActive: false });

    res.json({
      success: true,
      message: "Product deactivated successfully",
    });
  } catch (error) {
    console.error("Delete product error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to deactivate product",
    });
  }
});


// GET a single active product by ID
router.get("/:id", async (req, res) => {
  try {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        req.params.id,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }
    const products = await db.orm.public.Product.where({
      id: req.params.id,
      isActive: true,
    })
      .limit(1)
      .all();

    const product = products[0];

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.json({
      success: true,
      message: "Product fetched successfully",
      data: product,
    });
  } catch (error) {
    console.error("Single product error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch product",
    });
  }
});

export default router;
