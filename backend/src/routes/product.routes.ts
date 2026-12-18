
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
import pg from "pg";

// Dedicated pool for catalog search: filtering, sorting, counting and paging
// run in SQL so listings stay fast at catalog scale instead of hydrating
// every product row through the ORM.
let searchPool: pg.Pool | null = null;
function getSearchPool(): pg.Pool {
  if (!searchPool) {
    searchPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  }
  return searchPool;
}

// Resolve a submitted brand name to a Brand row id (case-insensitive). Returns
// null when no brand matches, so the caller can clear a stale link instead of
// keeping the previous brandId.
async function resolveBrandId(brandName: unknown): Promise<string | null> {
  if (typeof brandName !== "string" || !brandName.trim()) return null;
  const name = brandName.trim().toLowerCase();
  const brands = await db.orm.public.Brand.limit(1000).all();
  const match = brands.find(
    (brand) => brand.name.trim().toLowerCase() === name || brand.slug.toLowerCase() === name,
  );
  return match?.id ?? null;
}

const router = Router();

const adminHandler = (
  handler: (req: AuthRequest, res: import("express").Response) => Promise<void>,
) => {
  return (req: AuthRequest, res: import("express").Response) =>
    handler(req, res);
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// SHOW_DRAFTS=true in non-production also exposes inactive products so drafts
// can be reviewed before going live. Public pages otherwise show active only.
const showDrafts = () =>
  process.env.SHOW_DRAFTS === "true" && process.env.NODE_ENV !== "production";

const publicVisibility = () => (showDrafts() ? {} : { isActive: true });

// Collect a category and all descendant ids so listings cover subcategories.
async function categorySubtreeIds(rootId: string): Promise<string[]> {
  const categories = await db.orm.public.Category.limit(1000).all();
  const ids = [rootId];
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const category of categories) {
      if (category.parentId === current && !ids.includes(category.id)) {
        ids.push(category.id);
        stack.push(category.id);
      }
    }
  }
  return ids;
}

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

// GET all products visible to the public
router.get("/", async (_req, res) => {
  try {
    const products = await db.orm.public.Product
      .where(publicVisibility())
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
    const resolvedBrandId = await resolveBrandId(brand);

    const product = await db.transaction(async (tx) => {
      const createdProduct = await tx.orm.public.Product.create({
        categoryId,
        ...(manufacturerId !== undefined && { manufacturerId }),
        name,
        slug,
        sku,
        ...(manufacturerPartNumber !== undefined && { manufacturerPartNumber }),
        brand,
        brandId: resolvedBrandId,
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
      ...(brand !== undefined ? { brandId: await resolveBrandId(brand) } : {}),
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
    const like = `%${query}%`;
    const result = await getSearchPool().query(
      `SELECT id, name, sku, "manufacturerPartNumber"
       FROM "Product"
       WHERE ${showDrafts() ? "true" : `"isActive" = true`}
         AND (LOWER(name) LIKE $1 OR LOWER(sku) LIKE $1 OR LOWER(COALESCE("manufacturerPartNumber", '')) LIKE $1)
       ORDER BY "createdAt" DESC
       LIMIT 10`,
      [like],
    );
    res.json({
      success: true,
      message: "Search suggestions fetched",
      data: result.rows,
    });
  } catch (error) {
    console.error("Search suggestions error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch search suggestions" });
  }
});

const PAGE_SIZE_WHITELIST = [12, 24, 48];
const SORT_WHITELIST = ["relevance", "newest", "price_asc", "price_desc", "name_asc"];
const CONDITION_WHITELIST = ["NEW", "REFURBISHED", "USED"];
// Tags are derived from product attributes rather than stored, so they stay
// correct without an admin workflow. Each maps to a SQL predicate on `p`.
const TAG_WHITELIST = ["on_sale", "new_arrivals", "low_stock"];
const TAG_SQL: Record<string, string> = {
  on_sale: `p."salePrice" IS NOT NULL AND p."salePrice" > 0 AND p."salePrice" < p.price`,
  new_arrivals: `p."createdAt" >= NOW() - INTERVAL '30 days'`,
  low_stock: `p.stock > 0 AND p.stock <= p."lowStockThreshold"`,
};

// Facet cache: in-memory, keyed by the filter signature (no q, sort, page or
// pageSize), the catalog version and the current USD rate so an import, reprice
// or rate change invalidates it. Bounded so unauthenticated requests cannot
// grow process memory without limit: expired entries are pruned on every set
// and the size is capped at FACET_CACHE_MAX.
const FACET_CACHE_TTL_MS = 5 * 60 * 1000;
const FACET_CACHE_MAX = 200;
const facetCache = new Map<string, { at: number; version: string; facets: unknown }>();

function setFacetCache(key: string, entry: { at: number; version: string; facets: unknown }) {
  const now = Date.now();
  for (const [existingKey, existing] of facetCache) {
    if (now - existing.at >= FACET_CACHE_TTL_MS) facetCache.delete(existingKey);
  }
  if (!facetCache.has(key) && facetCache.size >= FACET_CACHE_MAX) {
    // Evict the oldest entry so the cache stays bounded.
    const oldest = [...facetCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) facetCache.delete(oldest[0]);
  }
  facetCache.set(key, entry);
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

async function catalogVersion(): Promise<string> {
  const result = await getSearchPool().query(
    `SELECT COUNT(*)::int AS n, MAX("updatedAt")::text AS v FROM "Product"`,
  );
  return `${result.rows[0]?.n ?? 0}:${result.rows[0]?.v ?? ""}`;
}

router.get("/search", async (req, res) => {
  try {
    // ---------- parse & validate ----------
    const q = String(req.query.q ?? "").trim().toLowerCase();
    const categorySlug = String(req.query.category ?? req.query.categorySlug ?? "").trim().toLowerCase();
    const categoryIdRaw = String(req.query.categoryId ?? "").trim();
    const brandRaw = String(req.query.brand ?? "").trim().toLowerCase();
    const conditionRaw = String(req.query.condition ?? "").trim().toUpperCase();
    const inStockRaw = String(req.query.inStock ?? "").trim().toLowerCase();
    const availability = inStockRaw === "1" || inStockRaw === "true"
      ? "in_stock"
      : String(req.query.availability ?? "").trim().toLowerCase();
    const minPriceRaw = String(req.query.minPrice ?? "").trim();
    const maxPriceRaw = String(req.query.maxPrice ?? "").trim();
    const sortRaw = String(req.query.sort ?? "newest").trim().toLowerCase();
    const pageRaw = Number(req.query.page ?? 1);
    const pageSizeRaw = req.query.pageSize ?? req.query.limit;

    if (sortRaw && !SORT_WHITELIST.includes(sortRaw)) {
      res.status(400).json({ success: false, message: `Invalid sort "${sortRaw}". Allowed: ${SORT_WHITELIST.join(", ")}.` });
      return;
    }
    if (!Number.isFinite(pageRaw) || pageRaw < 1) {
      res.status(400).json({ success: false, message: "Invalid page. Page must be an integer >= 1." });
      return;
    }
    const page = Math.floor(pageRaw);

    let pageSize: number;
    if (pageSizeRaw === undefined || pageSizeRaw === null || pageSizeRaw === "") {
      pageSize = 24;
    } else {
      // Legacy aliases map onto the whitelist; anything else is rejected.
      const legacyMap: Record<string, number> = { "8": 12, "10": 12, "20": 24, "40": 48, "60": 48 };
      const legacy = legacyMap[String(pageSizeRaw)];
      if (legacy !== undefined) pageSize = legacy;
      else {
        const parsed = Number(pageSizeRaw);
        if (!PAGE_SIZE_WHITELIST.includes(parsed)) {
          res.status(400).json({ success: false, message: `Invalid pageSize "${pageSizeRaw}". Allowed: ${PAGE_SIZE_WHITELIST.join(", ")}.` });
          return;
        }
        pageSize = parsed;
      }
    }

    const conditions = conditionRaw
      ? conditionRaw.split(",").map((entry) => entry.trim()).filter((entry) => CONDITION_WHITELIST.includes(entry))
      : [];
    const tags = String(req.query.tag ?? "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => TAG_WHITELIST.includes(entry));
    const price = {
      min: minPriceRaw && Number.isFinite(Number(minPriceRaw)) ? Math.max(0, Number(minPriceRaw)) : null,
      max: maxPriceRaw && Number.isFinite(Number(maxPriceRaw)) ? Math.max(0, Number(maxPriceRaw)) : null,
    };
    if (price.min !== null && price.max !== null && price.min > price.max) {
      const swapped = price.min;
      price.min = price.max;
      price.max = swapped;
    }

    // Category: expand slugs/ids to descendant ids so a parent category
    // includes products from all of its sub-categories.
    const categoryIds: string[] = [];
    const requestedCategoryIds = categoryIdRaw ? categoryIdRaw.split(",").map((id) => id.trim()).filter(Boolean) : [];
    for (const id of requestedCategoryIds) {
      for (const subtreeId of await categorySubtreeIds(id)) categoryIds.push(subtreeId);
    }
    if (requestedCategoryIds.length === 0 && categorySlug) {
      const categories = await db.orm.public.Category.limit(1000).all();
      const root = categories.find(
        (category) =>
          (category.slug ?? "").toLowerCase() === categorySlug ||
          category.name.toLowerCase() === categorySlug,
      );
      if (root) categoryIds.push(...(await categorySubtreeIds(root.id)));
    }

    const brandList = brandRaw ? brandRaw.split(",").map((entry) => entry.trim()).filter(Boolean) : [];

    // ---------- shared SQL pieces ----------
    // Each query gets its own bind-value collector, seeded with the FX rate
    // so the shared EFFECTIVE_PRICE_SQL can reference $1. bindFor() trims the
    // collector to the placeholders its SQL actually uses and renumbers them
    // contiguously (Postgres rejects $2 when $1 is never referenced).
    const usdRate = await getLatestUsdNgnRate();
    const EFFECTIVE_PRICE_SQL = `
      CASE
        WHEN p."salePrice" IS NOT NULL AND p."salePrice" > 0 THEN p."salePrice"
        WHEN p."sourceCurrency" = 'USD' AND p."sourcePrice" IS NOT NULL AND $1::numeric IS NOT NULL
          THEN p."sourcePrice" * $1::numeric
        ELSE p."price"
      END`;
    const bindFor = (sql: string, values: unknown[]): { sql: string; values: unknown[] } => {
      const used = [...new Set([...sql.matchAll(/\$(\d+)/g)].map((match) => Number(match[1])))]
        .sort((a, b) => a - b);
      const renumbered = used.map((old, index) => [old, index + 1] as const);
      const sqlRenumbered = renumbered.length === used.length && used.every((old, index) => old === index + 1)
        ? sql
        : sql.replace(/\$(\d+)/g, (match, digits) => {
            const mapped = renumbered.find(([old]) => old === Number(digits));
            return mapped ? `$${mapped[1]}` : match;
          });
      return { sql: sqlRenumbered, values: used.map((old) => values[old - 1]) };
    };

    type FilterOpts = {
      skipBrand?: boolean;
      skipCondition?: boolean;
      skipAvailability?: boolean;
      skipPrice?: boolean;
      skipTag?: boolean;
    };
    const buildWhere = (bind: unknown[], opts: FilterOpts = {}) => {
      const push = (value: unknown) => {
        bind.push(value);
        return `$${bind.length}`;
      };
      const clauses: string[] = [];
      if (!showDrafts()) clauses.push(`p."isActive" = true`);
      if (q) {
        const like = push(`%${q}%`);
        clauses.push(
          `(LOWER(p.name) LIKE ${like} OR LOWER(p.sku) LIKE ${like} OR LOWER(COALESCE(p."manufacturerPartNumber", '')) LIKE ${like})`,
        );
      }
      // Same brand identity the facets group by: the linked Brand row's name
      // when present, otherwise the raw brand text. A correlated subquery keeps
      // this usable in queries that do not join "Brand".
      if (brandList.length > 0 && !opts.skipBrand) {
        clauses.push(
          `LOWER(COALESCE((SELECT b.name FROM "Brand" b WHERE b.id = p."brandId"), p.brand)) = ANY(${push(brandList)}::text[])`,
        );
      }
      if (categoryIds.length > 0) clauses.push(`p."categoryId" = ANY(${push(categoryIds)}::uuid[])`);
      if (conditions.length > 0 && !opts.skipCondition) clauses.push(`UPPER(p.condition) = ANY(${push(conditions)}::text[])`);
      if (!opts.skipPrice) {
        if (price.min !== null) clauses.push(`${EFFECTIVE_PRICE_SQL} >= ${push(price.min)}`);
        if (price.max !== null) clauses.push(`${EFFECTIVE_PRICE_SQL} <= ${push(price.max)}`);
      }
      if (availability === "in_stock" && !opts.skipAvailability) clauses.push(`p.stock > 0`);
      else if (availability === "out_of_stock" && !opts.skipAvailability) clauses.push(`p.stock = 0`);
      if (tags.length > 0 && !opts.skipTag) {
        clauses.push(`(${tags.map((tag) => `(${TAG_SQL[tag]})`).join(" OR ")})`);
      }
      return clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    };

    // ---------- facets ----------
    const facets: {
      brands: { slug: string; name: string; count: number }[];
      conditions: { value: string; count: number }[];
      inStock: number;
      priceRange: { min: number; max: number };
      tags: { value: string; count: number }[];
    } = { brands: [], conditions: [], inStock: 0, priceRange: { min: 0, max: 0 }, tags: [] };

    // Text searches skip cache reuse (q is not part of the key) but still
    // compute facets, so filters stay populated while a search is active. The
    // USD rate is included because the result query uses it for price bounds.
    const facetKey = !q
      ? JSON.stringify([categoryIds.sort(), brandList.sort(), conditions, price, availability, tags, showDrafts(), usdRate])
      : null;
    const cached = facetKey ? facetCache.get(facetKey) : undefined;
    const version = facetKey ? await catalogVersion() : null;
    if (cached && cached.version === version && Date.now() - cached.at < FACET_CACHE_TTL_MS) {
      Object.assign(facets, cached.facets);
    } else {
        const bindBrands = [usdRate];
        const bindConditions = [usdRate];
        const bindStock = [usdRate];
        const bindPrice = [usdRate];
        const bindTags = [usdRate];
        const whereNoBrand = buildWhere(bindBrands, { skipBrand: true });
        const whereNoCondition = buildWhere(bindConditions, { skipCondition: true });
        const whereNoAvailability = buildWhere(bindStock, { skipAvailability: true });
        const whereNoPrice = buildWhere(bindPrice, { skipPrice: true });
        const whereNoTag = buildWhere(bindTags, { skipTag: true });
        const brandsSql = `SELECT COALESCE(b.slug, '') AS slug, COALESCE(b.name, p.brand) AS name, COUNT(*)::int AS count
             FROM "Product" p LEFT JOIN "Brand" b ON b.id = p."brandId"
             ${whereNoBrand}
             GROUP BY b.slug, b.name, p.brand HAVING COUNT(*) > 0 ORDER BY count DESC, name ASC`;
        const conditionsSql = `SELECT UPPER(p.condition) AS value, COUNT(*)::int AS count
             FROM "Product" p ${whereNoCondition}
             GROUP BY UPPER(p.condition) HAVING COUNT(*) > 0 ORDER BY count DESC`;
        const stockSql = `SELECT COUNT(*)::int AS count FROM "Product" p
             ${whereNoAvailability}${whereNoAvailability ? " AND" : " WHERE"} p.stock > 0`;
        const priceSql = `SELECT MIN(${EFFECTIVE_PRICE_SQL})::float8 AS min, MAX(${EFFECTIVE_PRICE_SQL})::float8 AS max
             FROM "Product" p ${whereNoPrice}`;
        const tagsSql = `SELECT
              COUNT(*) FILTER (WHERE ${TAG_SQL.on_sale})::int AS on_sale,
              COUNT(*) FILTER (WHERE ${TAG_SQL.new_arrivals})::int AS new_arrivals,
              COUNT(*) FILTER (WHERE ${TAG_SQL.low_stock})::int AS low_stock
             FROM "Product" p ${whereNoTag}`;
        const [brandFacets, conditionFacets, stockFacet, priceFacet, tagsFacet] = await Promise.all([
          ...[brandsSql, conditionsSql, stockSql, priceSql, tagsSql].map((facetSql, index) => {
            const binding = bindFor(facetSql, [bindBrands, bindConditions, bindStock, bindPrice, bindTags][index]);
            return getSearchPool().query(binding.sql, binding.values);
          }),
        ]);
        // The SQL groups by the linked brand row and the raw brand text, so a
        // brand can appear twice (e.g. "Cisco" linked + products whose brand
        // text is "Cisco Meraki" under the Cisco brand row). Merge by slug.
        const mergedBrandFacets = new Map<string, { slug: string; name: string; count: number }>();
        for (const row of brandFacets.rows) {
          const name = row.name;
          if (!name) continue;
          const slug = row.slug || slugify(name);
          const key = `${slug}|${name.toLowerCase()}`;
          const existing = mergedBrandFacets.get(key);
          if (existing) existing.count += Number(row.count);
          else mergedBrandFacets.set(key, { slug, name, count: Number(row.count) });
        }
        facets.brands = [...mergedBrandFacets.values()].sort(
          (a, b) => b.count - a.count || a.name.localeCompare(b.name),
        );
        facets.conditions = conditionFacets.rows.map((row: any) => ({ value: row.value, count: Number(row.count) }));
        facets.inStock = Number(stockFacet.rows[0]?.count ?? 0);
        const tagCounts = tagsFacet.rows[0] ?? {};
        facets.tags = TAG_WHITELIST
          .map((tag) => ({ value: tag, count: Number(tagCounts[tag] ?? 0) }))
          .filter((entry) => entry.count > 0);
        facets.priceRange = {
          min: Math.floor(Number(priceFacet.rows[0]?.min ?? 0)),
          max: Math.ceil(Number(priceFacet.rows[0]?.max ?? 0)),
        };
        if (facetKey) setFacetCache(facetKey, { at: Date.now(), version: version ?? '', facets });
    }

    // ---------- results ----------
    const orderBy =
      sortRaw === "price_asc" ? `ORDER BY effective_price ASC, p.id ASC`
      : sortRaw === "price_desc" ? `ORDER BY effective_price DESC, p.id ASC`
      : sortRaw === "name_asc" ? `ORDER BY LOWER(p.name) ASC, p.id ASC`
      : `ORDER BY p."createdAt" DESC, p.id ASC`;

    const offset = (page - 1) * pageSize;
    const bindResults = [usdRate];
    const whereResults = buildWhere(bindResults);
    const limitPlaceholder = (() => {
      bindResults.push(pageSize);
      return `$${bindResults.length}`;
    })();
    const offsetPlaceholder = (() => {
      bindResults.push(offset);
      return `$${bindResults.length}`;
    })();
    const sql = `
      SELECT p.*, ${EFFECTIVE_PRICE_SQL} AS effective_price, COUNT(*) OVER() AS total_count
      FROM "Product" p
      ${whereResults}
      ${orderBy}
      LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`;

    const resultsBinding = bindFor(sql, bindResults);
    const result = await getSearchPool().query(resultsBinding.sql, resultsBinding.values);
    let total = Number(result.rows[0]?.total_count ?? 0);
    // COUNT(*) OVER() disappears when the requested page is empty (out-of-range
    // page), so run an independent count in that case to keep total/totalPages.
    if (result.rows.length === 0 && offset > 0) {
      const countBind = [usdRate];
      const whereCount = buildWhere(countBind);
      const countBinding = bindFor(`SELECT COUNT(*)::int AS total_count FROM "Product" p ${whereCount}`, countBind);
      const countResult = await getSearchPool().query(countBinding.sql, countBinding.values);
      total = Number(countResult.rows[0]?.total_count ?? 0);
    }
    const data = result.rows.map((row: Record<string, unknown>) => {
      const { effective_price, total_count, ...product } = row;
      return { ...product, price: Number(effective_price).toFixed(2) };
    });

    res.json({
      success: true,
      message: "Product search completed",
      data,
      products: data,
      count: data.length,
      total,
      page,
      pageSize,
      facets,
      pagination: {
        page,
        limit: pageSize,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        hasNextPage: offset + pageSize < total,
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

    const products = await db.orm.public.Product
      .where({ id, ...publicVisibility() })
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

    // Category and brand names for breadcrumbs and related-product lookups.
    let categoryName: string | null = null;
    let categorySlug: string | null = null;
    if (product.categoryId) {
      const categories = await db.orm.public.Category
        .where({ id: product.categoryId })
        .limit(1)
        .all();
      categoryName = categories[0]?.name ?? null;
      categorySlug = categories[0]?.slug ?? null;
    }
    let brandName: string | null = product.brand || null;
    let brandSlugValue: string | null = null;
    if (product.brandId) {
      const brands = await db.orm.public.Brand
        .where({ id: product.brandId })
        .limit(1)
        .all();
      if (brands[0]) {
        brandName = brands[0].name;
        brandSlugValue = brands[0].slug;
      }
    }

    res.json({
      success: true,
      message: "Product fetched successfully",
      data: {
        ...product,
        price: effectiveNgnPrice(product, usdRate).toFixed(2),
        categoryName,
        categorySlug,
        brandName,
        brandSlug: brandSlugValue,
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
