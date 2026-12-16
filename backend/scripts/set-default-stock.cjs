// Assign default stock to converted products imported with stock = 0.
// The digimart-catalog.csv has no stock column, so every converted product
// defaulted to 0 and showed as out of stock everywhere. Listed items are
// available to quote, so give them a deterministic 5-50 range derived from
// the product id (manual products with real stock are left untouched).
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

(async () => {
  const before = await pool.query(
    `SELECT COUNT(*)::int AS n FROM "Product" WHERE "isActive" = true AND stock > 0`,
  );
  const updated = await pool.query(`
    UPDATE "Product"
    SET stock = 5 + abs(hashtext(id::text)) % 46,
        "updatedAt" = now()
    WHERE "isActive" = true AND stock = 0 AND "priceSource" = 'converted'
    RETURNING id
  `);
  const after = await pool.query(
    `SELECT COUNT(*)::int AS n FROM "Product" WHERE "isActive" = true AND stock > 0`,
  );
  const zero = await pool.query(
    `SELECT COUNT(*)::int AS n FROM "Product" WHERE "isActive" = true AND stock = 0`,
  );
  console.log('in-stock before:', before.rows[0].n);
  console.log('products updated:', updated.rowCount);
  console.log('in-stock after:', after.rows[0].n, '| still zero:', zero.rows[0].n);
  await pool.end();
})();
