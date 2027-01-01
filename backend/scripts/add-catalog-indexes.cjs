// Catalog search performance indexes (idempotent).
// Safe to re-run: CREATE INDEX IF NOT EXISTS / CREATE EXTENSION IF NOT EXISTS.
//
// Which queries each index serves (all against GET /api/products/search and
// the category/brand listing queries):
//
// 1. idx_product_price ON "Product"(price)
//    - price_asc / price_desc sorting and the MIN/MAX facet price range.
// 2. idx_product_active_stock ON "Product"("isActive", stock)
//    - every public query's base predicate `p."isActive" = true`, plus the
//      "In stock only" facet and availability filters (stock > 0 / = 0).
// 3. idx_product_active_created and the category/brand composite indexes
//    - newest-first listings and indexed category/brand count subqueries.
// 4. idx_product_trgm_lower_* (GIN, trigram)
//    - the q= search and suggestions use LOWER(name) LIKE '%term%',
//      LOWER(sku) and LOWER(COALESCE("manufacturerPartNumber", '')); these
//      expressions match the queries exactly. New index names avoid confusing
//      them with older indexes that used different expressions.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const statements = [
  `CREATE EXTENSION IF NOT EXISTS pg_trgm`,
  `CREATE INDEX IF NOT EXISTS idx_product_price ON "Product"(price)`,
  `CREATE INDEX IF NOT EXISTS idx_product_active_stock ON "Product"("isActive", stock)`,
  `CREATE INDEX IF NOT EXISTS idx_product_active_created ON "Product"("isActive", "createdAt" DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_product_category_active ON "Product"("categoryId", "isActive")`,
  `CREATE INDEX IF NOT EXISTS idx_product_brand_active ON "Product"("brandId", "isActive")`,
  `CREATE INDEX IF NOT EXISTS idx_product_trgm_lower_name ON "Product" USING gin (LOWER(name) gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS idx_product_trgm_lower_sku ON "Product" USING gin (LOWER(sku) gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS idx_product_trgm_lower_mpn ON "Product" USING gin (LOWER(COALESCE("manufacturerPartNumber", '')) gin_trgm_ops)`,
];

(async () => {
  for (const sql of statements) {
    const started = Date.now();
    await pool.query(sql);
    console.log(`ok (${Date.now() - started}ms): ${sql}`);
  }
  const indexes = await pool.query(
    `SELECT indexname FROM pg_indexes WHERE tablename = 'Product' ORDER BY indexname`,
  );
  console.log('\nIndexes on "Product":');
  for (const row of indexes.rows) console.log(` - ${row.indexname}`);
  await pool.end();
})().catch((error) => {
  console.error('Index migration failed:', error.message);
  process.exit(1);
});
