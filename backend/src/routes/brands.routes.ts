import { Router } from "express";
import { Pool } from "pg";
import { db } from "../prisma/db.js";

const router = Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});

const slugify = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Public brand list with product counts.
// Optional ?categoryId=uuid[,uuid...] limits counts (and the list) to brands
// with products inside those categories, including their sub-categories.
router.get("/", async (req, res) => {
  try {
    const categoryIds = String(req.query.categoryId ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);

    let result;
    if (categoryIds.length > 0) {
      result = await pool.query(
        `
        WITH RECURSIVE subtree AS (
          SELECT id FROM "Category" WHERE id = ANY($1::uuid[])
          UNION
          SELECT c.id FROM "Category" c JOIN subtree s ON c."parentId" = s.id
        )
        SELECT b.*,
               COUNT(p.id)::int AS "productCount"
        FROM "Brand" b
        JOIN "Product" p
          ON p."brandId" = b.id
         AND p."isActive" = true
         AND p."categoryId" IN (SELECT id FROM subtree)
        GROUP BY b.id
        ORDER BY "productCount" DESC, b.name ASC
      `,
        [categoryIds],
      );
    } else {
      result = await pool.query(`
        SELECT b.*,
               COALESCE(p."productCount", 0)::int AS "productCount"
        FROM "Brand" b
        LEFT JOIN (
          SELECT "brandId", COUNT(*)::int AS "productCount"
          FROM "Product"
          WHERE "isActive" = true AND "brandId" IS NOT NULL
          GROUP BY "brandId"
        ) p ON p."brandId" = b.id
        ORDER BY COALESCE(p."productCount", 0) DESC, b.name ASC
      `);
    }
    const data = result.rows.map((row) => ({
      ...row,
      slug: row.slug || slugify(row.name),
      productCount: Number(row.productCount ?? 0),
    }));
    res.json({
      success: true,
      message: "Brands fetched successfully",
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Brands error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch brands" });
  }
});

// Single brand by slug with its active products.
router.get("/:slug", async (req, res) => {
  try {
    const slug = String(req.params.slug ?? "").toLowerCase();
    const brands = await db.orm.public.Brand.limit(500).all();
    const brand = brands.find(
      (entry) => (entry.slug || slugify(entry.name)).toLowerCase() === slug ||
        entry.name.toLowerCase() === slug,
    );
    if (!brand) {
      res.status(404).json({ success: false, message: "Brand not found" });
      return;
    }
    const products = await db.orm.public.Product
      .where({ isActive: true, brandId: brand.id })
      .limit(100)
      .all();
    res.json({
      success: true,
      message: "Brand fetched successfully",
      data: {
        ...brand,
        slug: brand.slug || slugify(brand.name),
        products: products.map((product) => ({
          id: product.id,
          name: product.name,
          sku: product.sku,
          slug: product.slug,
          price: product.price,
          imageUrl: product.imageUrl,
          stock: product.stock,
          condition: product.condition,
        })),
      },
    });
  } catch (error) {
    console.error("Brand detail error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch brand" });
  }
});

export default router;
