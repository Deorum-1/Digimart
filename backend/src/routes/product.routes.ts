
import { Router } from "express";
import { db } from "../prisma/db.js";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";
import {
  effectiveNgnPrice,
  getLatestUsdNgnRate,
} from "../utils/pricing.js";

const router = Router();

const adminHandler = (
  handler: (req: AuthRequest, res: import("express").Response) => Promise<void>,
) => {
  return (req: AuthRequest, res: import("express").Response) =>
    handler(req, res);
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const getRequestDetails = (req: AuthRequest) => ({
  adminId: req.user!.userId,
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? null,
});

// GET inventory summary (ADMIN only)
router.get(
  "/admin/inventory/summary",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const products = await db.orm.public.Product.limit(1000).all();

      const totalProducts = products.length;
      const totalStock = products.reduce(
        (total, product) => total + product.stock,
        0,
      );

      const lowStockProducts = products.filter(
        (product) =>
          product.isActive &&
          product.stock <= product.lowStockThreshold,
      );

      const outOfStockProducts = products.filter(
        (product) => product.isActive && product.stock === 0,
      );

      res.json({
        success: true,
        message: "Inventory summary fetched successfully",
        data: {
          totalProducts,
          totalStock,
          lowStockCount: lowStockProducts.length,
          outOfStockCount: outOfStockProducts.length,
          lowStockProducts,
          outOfStockProducts,
        },
      });
    } catch (error) {
      console.error("Inventory summary error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch inventory summary",
      });
    }
  },
);

// GET low-stock products (ADMIN only)
router.get(
  "/admin/inventory/low-stock",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const products = await db.orm.public.Product.limit(1000).all();

      const lowStockProducts = products.filter(
        (product) =>
          product.isActive &&
          product.stock <= product.lowStockThreshold,
      );

      res.json({
        success: true,
        message: "Low-stock products fetched successfully",
        count: lowStockProducts.length,
        data: lowStockProducts,
      });
    } catch (error) {
      console.error("Low-stock products error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch low-stock products",
      });
    }
  },
);

// GET all inventory movements (ADMIN only)
router.get(
  "/admin/inventory/movements",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const movements = await db.orm.public.InventoryMovement
        .limit(100)
        .all();

      res.json({
        success: true,
        message: "Inventory movements fetched successfully",
        count: movements.length,
        data: movements,
      });
    } catch (error) {
      console.error("Inventory movements error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch inventory movements",
      });
    }
  },
);

// GET inventory movement history for a product (ADMIN only)
router.get(
  "/admin/:id/inventory-movements",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { id } = req.params;

      if (!id || !UUID_REGEX.test(id)) {
        res.status(400).json({
          success: false,
          message: "Invalid product ID",
        });
        return;
      }

      const products = await db.orm.public.Product
        .where({ id })
        .limit(1)
        .all();

      if (!products[0]) {
        res.status(404).json({
          success: false,
          message: "Product not found",
        });
        return;
      }

      const movements = await db.orm.public.InventoryMovement
        .where({ productId: id })
        .limit(100)
        .all();

      res.json({
        success: true,
        message: "Product inventory history fetched successfully",
        count: movements.length,
        data: movements,
      });
    } catch (error) {
      console.error("Product inventory history error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch product inventory history",
      });
    }
  },
);

// GET all products (ADMIN only, including inactive products)
router.get(
  "/admin/all",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const products = await db.orm.public.Product.limit(100).all();

      res.json({
        success: true,
        message: "All products fetched successfully",
        count: products.length,
        data: products,
      });
    } catch (error) {
      console.error("Admin products error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch all products",
      });
    }
  },
);

// GET all active products
router.get("/", async (_req, res) => {
  try {
    const products = await db.orm.public.Product.where({ isActive: true })
      .limit(20)
      .all();

    const usdRate = await getLatestUsdNgnRate();
    const data = products.map((product) => ({
      ...product,
      price: effectiveNgnPrice(product, usdRate).toFixed(2),
    }));

    res.json({
      success: true,
      message: "Products fetched successfully",
      count: data.length,
      data,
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
router.post("/", authenticate, authorize("ADMIN"), adminHandler(async (req, res) => {
  try {
    const {
      categoryId,
      manufacturerId,
      name,
      slug,
      sku,
      manufacturerPartNumber,
      brand,
      description,
      warranty,
      condition,
      lifecycleStatus,
      price,
      stock,
      imageUrl,
      isActive,
      lowStockThreshold,
      sourcePrice,
      sourceCurrency,
      salePrice,
      compareAtPrice,
    } = req.body;

    if (
      !categoryId ||
      !name ||
      !slug ||
      !sku ||
      !brand ||
      price === undefined ||
      price === null
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide all required product fields",
      });
      return;
    }

    if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
      res.status(400).json({
        success: false,
        message: "Price must be a valid positive number",
      });
      return;
    }

    if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) {
      res.status(400).json({
        success: false,
        message: "Stock must be a non-negative integer",
      });
      return;
    }

    if (
      lowStockThreshold !== undefined &&
      (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0)
    ) {
      res.status(400).json({
        success: false,
        message: "Low-stock threshold must be a non-negative integer",
      });
      return;
    }

    const initialStock = stock ?? 0;

    const product = await db.transaction(async (tx) => {
      const createdProduct = await tx.orm.public.Product.create({
        categoryId,
        ...(manufacturerId !== undefined && { manufacturerId }),
        name,
        slug,
        sku,
        ...(manufacturerPartNumber !== undefined && { manufacturerPartNumber }),
        brand,
        description: description ?? null,
        ...(warranty !== undefined && { warranty }),
        ...(condition !== undefined && { condition }),
        ...(lifecycleStatus !== undefined && { lifecycleStatus }),
        price: Number(price).toFixed(2),
        stock: initialStock,
        imageUrl: imageUrl ?? null,
        isActive: isActive ?? true,
        lowStockThreshold: lowStockThreshold ?? 5,
        ...(sourcePrice !== undefined && { sourcePrice: Number(sourcePrice).toFixed(2) }),
        ...(sourceCurrency !== undefined && { sourceCurrency: String(sourceCurrency).toUpperCase() }),
        ...(salePrice !== undefined && { salePrice: Number(salePrice).toFixed(2) }),
        ...(compareAtPrice !== undefined && { compareAtPrice: Number(compareAtPrice).toFixed(2) }),
      });

      if (initialStock > 0) {
        await tx.orm.public.InventoryMovement.create({
          productId: createdProduct.id,
          adminId: req.user!.userId,
          movementType: "IN",
          quantity: initialStock,
          previousStock: 0,
          newStock: initialStock,
          reason: "Initial product stock",
          reference: createdProduct.sku,
        });
      }

      return createdProduct;
    });

    await logAdminActivity({
      ...getRequestDetails(req as AuthRequest),
      action: "CREATE",
      resourceType: "PRODUCT",
      resourceId: product.id,
      description: `Created product: ${product.name} (SKU: ${product.sku})`,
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
}));

// PUT update an existing product
router.put("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    if (!req.body || typeof req.body !== "object") {
      res.status(400).json({
        success: false,
        message: "Please provide product details to update",
      });
      return;
    }

    const {
      categoryId,
      manufacturerId,
      name,
      slug,
      sku,
      manufacturerPartNumber,
      brand,
      description,
      warranty,
      condition,
      lifecycleStatus,
      price,
      stock,
      imageUrl,
      isActive,
      lowStockThreshold,
      sourcePrice,
      sourceCurrency,
      salePrice,
      compareAtPrice,
    } = req.body;

    if (stock !== undefined) {
      res.status(400).json({
        success: false,
        message: "Use PATCH /:id/stock to update product stock",
      });
      return;
    }

    if (
      price !== undefined &&
      (!Number.isFinite(Number(price)) || Number(price) <= 0)
    ) {
      res.status(400).json({
        success: false,
        message: "Price must be a valid positive number",
      });
      return;
    }

    if (
      lowStockThreshold !== undefined &&
      (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0)
    ) {
      res.status(400).json({
        success: false,
        message: "Low-stock threshold must be a non-negative integer",
      });
      return;
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      res.status(400).json({
        success: false,
        message: "isActive must be a boolean",
      });
      return;
    }

    const updateData = {
      ...(categoryId !== undefined && { categoryId }),
      ...(manufacturerId !== undefined && { manufacturerId }),
      ...(name !== undefined && { name }),
      ...(slug !== undefined && { slug }),
      ...(sku !== undefined && { sku }),
      ...(manufacturerPartNumber !== undefined && { manufacturerPartNumber }),
      ...(brand !== undefined && { brand }),
      ...(description !== undefined && { description }),
      ...(warranty !== undefined && { warranty }),
      ...(condition !== undefined && { condition }),
      ...(lifecycleStatus !== undefined && { lifecycleStatus }),
      ...(price !== undefined ? { price: Number(price).toFixed(2) } : {}),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(isActive !== undefined && { isActive }),
      ...(lowStockThreshold !== undefined && { lowStockThreshold }),
      ...(sourcePrice !== undefined && { sourcePrice: Number(sourcePrice).toFixed(2) }),
      ...(sourceCurrency !== undefined && { sourceCurrency: String(sourceCurrency).toUpperCase() }),
      ...(salePrice !== undefined && { salePrice: Number(salePrice).toFixed(2) }),
      ...(compareAtPrice !== undefined && { compareAtPrice: Number(compareAtPrice).toFixed(2) }),
    };

    if (Object.keys(updateData).length === 0) {
      res.status(400).json({
        success: false,
        message: "No product details provided for update",
      });
      return;
    }

    const product = await db.orm.public.Product
      .where({ id })
      .update(updateData);

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    const requestDetails = getRequestDetails(req as AuthRequest);

    await logAdminActivity({
      ...requestDetails,
      action: "UPDATE",
      resourceType: "PRODUCT",
      resourceId: product.id,
      description: `Updated product: ${product.name} (SKU: ${product.sku})`,
    });

    if (isActive !== undefined) {
      await logAdminActivity({
        ...requestDetails,
        action: isActive ? "ACTIVATE" : "DEACTIVATE",
        resourceType: "PRODUCT",
        resourceId: product.id,
        description: `${isActive ? "Activated" : "Deactivated"} product: ${product.name}`,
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

router.get("/:id/media", async (req, res) => {
  try {
    const media = await db.orm.public.ProductMedia
      .where({ productId: req.params.id })
      .all();
    res.json({ success: true, message: "Product media fetched successfully", data: media });
  } catch (error) {
    console.error("Fetch product media error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch product media" });
  }
});

router.post("/:id/media", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { url, altText, sortOrder, isPrimary } = req.body;
    if (typeof url !== "string" || !url.trim()) {
      res.status(400).json({ success: false, message: "Media URL is required" });
      return;
    }
    const media = await db.orm.public.ProductMedia.create({
      productId: req.params.id,
      url: url.trim(),
      altText: altText ?? null,
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
      isPrimary: typeof isPrimary === "boolean" ? isPrimary : false,
    });
    res.status(201).json({ success: true, message: "Product media created", data: media });
  } catch (error) {
    console.error("Create product media error:", error);
    res.status(500).json({ success: false, message: "Failed to create product media" });
  }
});

router.get("/:id/specifications", async (req, res) => {
  try {
    const specifications = await db.orm.public.ProductSpecification
      .where({ productId: req.params.id })
      .all();
    res.json({ success: true, message: "Product specifications fetched successfully", data: specifications });
  } catch (error) {
    console.error("Fetch product specifications error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch product specifications" });
  }
});

router.post("/:id/specifications", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { groupName, name, value, sortOrder } = req.body;
    if (
      typeof groupName !== "string" ||
      !groupName.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof value !== "string"
    ) {
      res.status(400).json({ success: false, message: "Specification group, name and value are required" });
      return;
    }
    const specification = await db.orm.public.ProductSpecification.create({
      productId: req.params.id,
      groupName: groupName.trim(),
      name: name.trim(),
      value,
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
    });
    res.status(201).json({ success: true, message: "Product specification created", data: specification });
  } catch (error) {
    console.error("Create product specification error:", error);
    res.status(500).json({ success: false, message: "Failed to create product specification" });
  }
});

router.get("/:id/variants", async (req, res) => {
  try {
    const variants = await db.orm.public.ProductVariant
      .where({ productId: req.params.id })
      .all();
    res.json({ success: true, message: "Product variants fetched successfully", data: variants });
  } catch (error) {
    console.error("Fetch product variants error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch product variants" });
  }
});

router.post("/:id/variants", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { name, sku, price, stock, isActive } = req.body;
    if (typeof name !== "string" || !name.trim() || typeof sku !== "string" || !sku.trim()) {
      res.status(400).json({ success: false, message: "Variant name and SKU are required" });
      return;
    }
    if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) {
      res.status(400).json({ success: false, message: "Variant stock must be a non-negative integer" });
      return;
    }
    const variant = await db.orm.public.ProductVariant.create({
      productId: req.params.id,
      name: name.trim(),
      sku: sku.trim(),
      price: price === undefined ? null : Number(price).toFixed(2),
      stock: stock ?? 0,
      isActive: typeof isActive === "boolean" ? isActive : true,
    });
    res.status(201).json({ success: true, message: "Product variant created", data: variant });
  } catch (error) {
    console.error("Create product variant error:", error);
    res.status(500).json({ success: false, message: "Failed to create product variant" });
  }
});

router.get("/suggestions", async (req, res) => {
  try {
    const query = String(req.query.q ?? "").trim().toLowerCase();
    if (!query) {
      res.json({ success: true, message: "Search suggestions", data: [] });
      return;
    }
    const products = await db.orm.public.Product
      .where({ isActive: true })
      .limit(500)
      .all();
    const suggestions = products
      .filter((product) =>
        product.name.toLowerCase().includes(query) ||
        product.sku.toLowerCase().includes(query) ||
        (product.manufacturerPartNumber ?? "").toLowerCase().includes(query),
      )
      .slice(0, 10)
      .map((product) => ({
        id: product.id,
        name: product.name,
        sku: product.sku,
        manufacturerPartNumber: product.manufacturerPartNumber,
      }));
    res.json({
      success: true,
      message: "Search suggestions fetched",
      data: suggestions,
    });
  } catch (error) {
    console.error("Search suggestions error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch search suggestions" });
  }
});

router.get("/search", async (req, res) => {
  try {
    const query = String(req.query.q ?? "").trim().toLowerCase();
    const brand = String(req.query.brand ?? "").trim().toLowerCase();
    const categoryId = String(req.query.categoryId ?? "").trim();
    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);
    const availability = String(req.query.availability ?? "").trim().toLowerCase();
    const specName = String(req.query.specName ?? "").trim().toLowerCase();
    const specValue = String(req.query.specValue ?? "").trim().toLowerCase();
    const sort = String(req.query.sort ?? "relevance").trim().toLowerCase();
    const parsedPage = Number(req.query.page);
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const parsedLimit = Number(req.query.limit);
    const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 100)
      : 20;

    let products = await db.orm.public.Product
      .where({ isActive: true })
      .limit(1000)
      .all();

    const usdRate = await getLatestUsdNgnRate();
    const effectivePrices = new Map(
      products.map((product) => [
        product.id,
        effectiveNgnPrice(product, usdRate),
      ]),
    );

    const specifications = specName || specValue
      ? await db.orm.public.ProductSpecification.limit(2000).all()
      : [];

    products = products.filter((product) => {
      const matchesQuery =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.sku.toLowerCase().includes(query) ||
        (product.manufacturerPartNumber ?? "").toLowerCase().includes(query) ||
        product.brand.toLowerCase().includes(query);
      const matchesBrand =
        !brand || product.brand.toLowerCase() === brand;
      const matchesCategory =
        !categoryId || product.categoryId === categoryId;
      const price = effectivePrices.get(product.id) ?? Number(product.price);
      const matchesMin =
        !Number.isFinite(minPrice) || price >= minPrice;
      const matchesMax =
        !Number.isFinite(maxPrice) || price <= maxPrice;
      const matchesAvailability =
        !availability ||
        (availability === "in_stock" && product.stock > 0) ||
        (availability === "out_of_stock" && product.stock === 0);
      const matchesSpecifications =
        (!specName && !specValue) ||
        specifications.some((specification) =>
          specification.productId === product.id &&
          (!specName || specification.name.toLowerCase() === specName) &&
          (!specValue || specification.value.toLowerCase().includes(specValue)),
        );
      return (
        matchesQuery &&
        matchesBrand &&
        matchesCategory &&
        matchesMin &&
        matchesMax &&
        matchesAvailability &&
        matchesSpecifications
      );
    });

    if (sort === "price_asc") {
      products.sort(
        (a, b) =>
          (effectivePrices.get(a.id) ?? 0) - (effectivePrices.get(b.id) ?? 0),
      );
    } else if (sort === "price_desc") {
      products.sort(
        (a, b) =>
          (effectivePrices.get(b.id) ?? 0) - (effectivePrices.get(a.id) ?? 0),
      );
    } else if (sort === "newest") {
      products.sort((a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime(),
      );
    }

    const total = products.length;
    const offset = (page - 1) * limit;
    const paginated = products.slice(offset, offset + limit);

    res.json({
      success: true,
      message: "Product search completed",
      data: paginated.map((product) => ({
        ...product,
        price: (effectivePrices.get(product.id) ?? Number(product.price)).toFixed(2),
      })),
      count: paginated.length,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: offset + limit < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Product search error:", error);
    res.status(500).json({ success: false, message: "Failed to search products" });
  }
});

// DELETE (soft delete) a product
router.delete("/:id", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    const products = await db.orm.public.Product
      .where({ id, isActive: true })
      .limit(1)
      .all();

    const product = products[0];

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    await db.orm.public.Product
      .where({ id })
      .update({ isActive: false });

    await logAdminActivity({
      ...getRequestDetails(req as AuthRequest),
      action: "DEACTIVATE",
      resourceType: "PRODUCT",
      resourceId: product.id,
      description: `Deactivated product: ${product.name} (SKU: ${product.sku})`,
    });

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

// PATCH adjust product stock (ADMIN only)
router.patch(
  "/:id/stock",
  authenticate,
  authorize("ADMIN"),
  adminHandler(async (req, res) => {
    try {
      const id = String(req.params.id);
      const { movementType, quantity, stock, reason, reference } = req.body;

      if (!id || !UUID_REGEX.test(id)) {
        res.status(400).json({
          success: false,
          message: "Invalid product ID",
        });
        return;
      }

      if (!["IN", "OUT", "ADJUSTMENT"].includes(movementType)) {
        res.status(400).json({
          success: false,
          message: "Movement type must be IN, OUT, or ADJUSTMENT",
        });
        return;
      }

      if (typeof reason !== "string" || !reason.trim()) {
        res.status(400).json({
          success: false,
          message: "Please provide a reason for this stock adjustment",
        });
        return;
      }

      if (
        movementType === "ADJUSTMENT" &&
        (!Number.isInteger(stock) || stock < 0)
      ) {
        res.status(400).json({
          success: false,
          message: "For ADJUSTMENT, provide a non-negative target stock",
        });
        return;
      }

      if (
        movementType !== "ADJUSTMENT" &&
        (!Number.isInteger(quantity) || quantity <= 0)
      ) {
        res.status(400).json({
          success: false,
          message: "Quantity must be a positive integer",
        });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const products = await tx.orm.public.Product
          .where({ id })
          .forUpdate()
          .limit(1)
          .all();

        const product = products[0];

        if (!product) {
          return { notFound: true as const };
        }

        const previousStock = product.stock;

        let newStock: number;

        if (movementType === "IN") {
          newStock = previousStock + quantity;
        } else if (movementType === "OUT") {
          newStock = previousStock - quantity;
        } else {
          newStock = stock;
        }

        if (newStock < 0) {
          return {
            insufficientStock: true as const,
            availableStock: previousStock,
          };
        }

        const updatedProduct = await tx.orm.public.Product
          .where({ id })
          .update({ stock: newStock });

        if (!updatedProduct) {
          return { notFound: true as const };
        }

        await tx.orm.public.InventoryMovement.create({
          productId: id,
          adminId: req.user!.userId,
          movementType,
          quantity:
            movementType === "ADJUSTMENT"
              ? Math.abs(newStock - previousStock)
              : quantity,
          previousStock,
          newStock,
          reason: reason.trim(),
          reference: reference ?? null,
        });

        return {
          product: updatedProduct,
          previousStock,
          newStock,
        };
      });

      if ("notFound" in result) {
        res.status(404).json({
          success: false,
          message: "Product not found",
        });
        return;
      }

      if ("insufficientStock" in result) {
        res.status(400).json({
          success: false,
          message: "Insufficient stock for this operation",
          availableStock: result.availableStock,
        });
        return;
      }

      await logAdminActivity({
        ...getRequestDetails(req as AuthRequest),
        action: "UPDATE_STOCK",
        resourceType: "PRODUCT",
        resourceId: result.product.id,
        description: `${movementType}: ${result.previousStock} → ${result.newStock}. Reason: ${reason.trim()}`,
      });

      res.json({
        success: true,
        message: "Product stock adjusted successfully",
        data: {
          id: result.product.id,
          name: result.product.name,
          movementType,
          previousStock: result.previousStock,
          newStock: result.newStock,
        },
      });
    } catch (error) {
      console.error("Update stock error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to adjust product stock",
      });
    }
  }),
);

// GET a single active product by ID
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !UUID_REGEX.test(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    const products = await db.orm.public.Product.where({
      id,
      isActive: true,
    })
      .limit(1)
      .all();

    const product = products[0];

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    const usdRate = await getLatestUsdNgnRate();

    res.json({
      success: true,
      message: "Product fetched successfully",
      data: {
        ...product,
        price: effectiveNgnPrice(product, usdRate).toFixed(2),
      },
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
