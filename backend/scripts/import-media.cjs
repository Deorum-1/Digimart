// Populate ProductMedia gallery rows from product-image.csv.
// Gallery = primary image (isPrimary) + pipe-separated additional URLs.
// Matching reuses the import-images order: exact title -> entity-normalized
// title -> SKU prefix. Skips products that already have media rows.
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function parseCsvLine(line) {
  const fields = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { fields.push(cur); cur = ''; }
    else cur += ch;
  }
  fields.push(cur);
  return fields;
}

const decodeEntities = (s) => s
  .replace(/&quot;/g, '"')
  .replace(/&#039;|&#39;/g, "'")
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ')
  .trim();

(async () => {
  const csv = fs.readFileSync('../product-image.csv', 'utf8').replace(/^\uFEFF/, '');
  const lines = csv.split(/\r?\n/).slice(1).filter(Boolean);
  const byTitle = new Map();
  const byNormTitle = new Map();
  const bySku = new Map();
  for (const line of lines) {
    const f = parseCsvLine(line);
    if (f.length < 5) continue;
    const title = f[0].trim();
    const primary = f[2].trim();
    const additional = (f[4] || '').split('|').map((u) => u.trim()).filter(Boolean);
    if (!title || (!primary && additional.length === 0)) continue;
    const entry = { primary, additional };
    byTitle.set(title.toLowerCase(), entry);
    const norm = decodeEntities(title).toLowerCase();
    if (!byNormTitle.has(norm)) byNormTitle.set(norm, entry);
    const sku = title.split(',')[0].trim().toLowerCase();
    if (sku && !bySku.has(sku)) bySku.set(sku, entry);
  }

  const products = (await pool.query(
    `SELECT p.id, p.name, p.sku, p."imageUrl"
     FROM "Product" p
     WHERE p."isActive" = true
       AND NOT EXISTS (SELECT 1 FROM "ProductMedia" m WHERE m."productId" = p.id)`,
  )).rows;
  console.log('products without media rows:', products.length);

  const rows = [];
  let noImages = 0;
  for (const p of products) {
    const name = p.name.toLowerCase().trim();
    const entry =
      byTitle.get(name) ||
      byNormTitle.get(decodeEntities(p.name).toLowerCase()) ||
      ((p.sku || '').toLowerCase().trim() ? bySku.get((p.sku || '').toLowerCase().trim()) : null);
    if (!entry) { noImages++; continue; }
    const urls = [...new Set([entry.primary || p.imageUrl, ...entry.additional].filter(Boolean))];
    if (urls.length === 0) { noImages++; continue; }
    urls.forEach((url, index) => {
      rows.push({ productId: p.id, url, altText: p.name, sortOrder: index, isPrimary: index === 0 });
    });
  }
  console.log('media rows to insert:', rows.length, '| products with no image data:', noImages);

  // Insert complete galleries atomically: one transaction on a single client
  // means a failure part-way through cannot leave a partially imported
  // gallery committed (which the NOT EXISTS filter would then skip on retry).
  const client = await pool.connect();
  let insertedProducts = 0;
  try {
    await client.query('BEGIN');
    const BATCH = 500;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH);
      const values = [];
      const params = [];
      batch.forEach((r, idx) => {
        const b = idx * 5;
        values.push(`$${b + 1}::uuid, $${b + 2}::text, $${b + 3}::text, $${b + 4}::int, $${b + 5}::boolean, now()`);
        params.push(r.productId, r.url, r.altText, r.sortOrder, r.isPrimary);
      });
      await client.query(
        `INSERT INTO "ProductMedia" (id, "productId", url, "altText", "sortOrder", "isPrimary", "createdAt")
         VALUES ${batch.map((_, idx) => `(gen_random_uuid(), ${values[idx]})`).join(',')}`,
        params,
      );
    }
    await client.query('COMMIT');
    insertedProducts = new Set(rows.map((r) => r.productId)).size;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  console.log('galleries imported:', insertedProducts);

  const check = await pool.query(`
    SELECT COUNT(*)::int AS media,
           COUNT(DISTINCT "productId")::int AS products
    FROM "ProductMedia"
  `);
  console.log('ProductMedia rows:', check.rows[0].media, '| distinct products:', check.rows[0].products);
  await pool.end();
})();
