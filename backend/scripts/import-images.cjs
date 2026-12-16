// Populate Product.imageUrl from product-image.csv.
// Matching order: exact title -> entity-normalized title -> SKU prefix.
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
  const byTitle = new Map();        // exact lowercase title -> url
  const byNormTitle = new Map();    // entity-decoded lowercase title -> url
  const bySku = new Map();          // title prefix before first comma -> url
  for (const line of lines) {
    const f = parseCsvLine(line);
    if (f.length < 3) continue;
    const title = f[0].trim(), url = f[2].trim();
    if (!title || !url) continue;
    byTitle.set(title.toLowerCase(), url);
    const norm = decodeEntities(title).toLowerCase();
    if (!byNormTitle.has(norm)) byNormTitle.set(norm, url);
    const sku = title.split(',')[0].trim().toLowerCase();
    if (sku && !bySku.has(sku)) bySku.set(sku, url);
  }
  console.log('CSV index:', byTitle.size, 'titles,', bySku.size, 'sku prefixes');

  const products = (await pool.query(
    `SELECT id, name, sku FROM "Product" WHERE "isActive" = true AND ("imageUrl" IS NULL OR "imageUrl" = '')`,
  )).rows;
  console.log('products without image:', products.length);

  const updates = [];
  let matched = 0;
  for (const p of products) {
    const name = p.name.toLowerCase().trim();
    let url = byTitle.get(name) || byNormTitle.get(decodeEntities(p.name).toLowerCase());
    if (!url) {
      const sku = (p.sku || '').toLowerCase().trim();
      if (sku) url = bySku.get(sku);
    }
    if (url) { matched++; updates.push([p.id, url]); }
  }
  console.log('matched:', matched, '| unmatched:', products.length - matched);

  const BATCH = 500;
  for (let i = 0; i < updates.length; i += BATCH) {
    const batch = updates.slice(i, i + BATCH);
    const values = [];
    const params = [];
    batch.forEach(([id, url], idx) => {
      values.push(`($${idx * 2 + 1}::uuid, $${idx * 2 + 2}::text)`);
      params.push(id, url);
    });
    await pool.query(
      `UPDATE "Product" p SET "imageUrl" = v.url, "updatedAt" = now()
       FROM (VALUES ${values.join(',')}) AS v(id, url)
       WHERE p.id = v.id`,
      params,
    );
  }
  console.log('updated rows:', updates.length);

  const check = await pool.query(
    `SELECT COUNT(*)::int AS total,
            COUNT("imageUrl")::int AS withImage
     FROM "Product" WHERE "isActive" = true`,
  );
  console.log('ACTIVE PRODUCTS:', check.rows[0].total, '| with imageUrl:', check.rows[0].withImage);
  await pool.end();
})();
