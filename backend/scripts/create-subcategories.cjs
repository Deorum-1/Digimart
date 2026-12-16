// Populate sub-categories for childless top categories and re-map
// transceiver/module/laptop products parked directly on top categories.
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const slugify = (v) =>
  v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

async function ensureChild(parentId, name) {
  const slug = slugify(name);
  const existing = await pool.query(
    `SELECT id FROM "Category" WHERE "parentId" = $1 AND (slug = $2 OR LOWER(name) = LOWER($3)) LIMIT 1`,
    [parentId, slug, name],
  );
  if (existing.rows.length) return existing.rows[0].id;
  // unique slug guard across the whole table
  let finalSlug = slug;
  for (let i = 2; ; i++) {
    const taken = await pool.query(`SELECT 1 FROM "Category" WHERE slug = $1 LIMIT 1`, [finalSlug]);
    if (!taken.rows.length) break;
    finalSlug = `${slug}-${i}`;
  }
  const inserted = await pool.query(
    `INSERT INTO "Category" (id, name, slug, "parentId", "sortOrder", "isActive", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, 0, true, now(), now())
     RETURNING id`,
    [name, finalSlug, parentId],
  );
  return inserted.rows[0].id;
}

async function topId(name) {
  const r = await pool.query(`SELECT id FROM "Category" WHERE "parentId" IS NULL AND LOWER(name) = LOWER($1)`, [name]);
  return r.rows[0]?.id ?? null;
}

// type bucket by product name (order matters)
function transceiverBucket(name) {
  const n = name.toLowerCase();
  if (/\bdac\b|direct attach|twinax/.test(n) || /\baoc\b|active optical/.test(n)) return 'DAC & AOC Cables';
  if (/qsfp28/.test(n)) return 'QSFP28 Transceivers';
  if (/sfp28/.test(n)) return 'SFP28 Transceivers';
  if (/qsfp/.test(n)) return 'QSFP+ Transceivers';
  if (/sfp\+|sfp-plus|sfp28/.test(n)) return 'SFP+ Transceivers';
  if (/gbic/.test(n)) return 'GBIC Transceivers';
  if (/xfp/.test(n)) return 'XFP Transceivers';
  return 'SFP Transceivers';
}

const TRANSCEIVER_EVIDENCE = /transceiver|\bsfp|\bqsfp|\bxfp|\bgbic|\bdac\b|\baoc\b|direct attach|twinax/i;

(async () => {
  const stats = { created: [], moved: {} };
  const move = (bucket, productIds) => {
    if (!productIds.length) return;
    stats.moved[bucket] = (stats.moved[bucket] ?? 0) + productIds.length;
    return pool.query(
      `UPDATE "Product" SET "categoryId" = $1, "updatedAt" = now() WHERE id = ANY($2)`,
      [bucket.id, productIds],
    );
  };

  // ---- Transceivers ----
  const trans = await topId('Transceivers');
  if (trans) {
    const acc = await topId('Accessories');
    const source = acc
      ? await pool.query(
          `SELECT id, name FROM "Product" WHERE "categoryId" = $1 AND "isActive" = true AND name ~* $2`,
          [acc, TRANSCEIVER_EVIDENCE.source],
        )
      : { rows: [] };
    const buckets = new Map();
    for (const p of source.rows) {
      const bucketName = transceiverBucket(p.name);
      if (!buckets.has(bucketName)) buckets.set(bucketName, []);
      buckets.get(bucketName).push(p.id);
    }
    for (const [bucketName, ids] of buckets) {
      const childId = await ensureChild(trans, bucketName);
      await move({ id: childId }, ids);
      stats.created.push(`${bucketName} (${ids.length} products)`);
    }
  }

  // ---- Modules & Cards ----
  const modules = await topId('Modules & Cards');
  if (modules) {
    const acc = await topId('Accessories');
    if (acc) {
      // non-transceiver module/card items left on Accessories
      const rows = await pool.query(
        `SELECT id, name FROM "Product"
         WHERE "categoryId" = $1 AND "isActive" = true
           AND (name ILIKE '%line card%' OR name ILIKE '%module%')
           AND NOT (name ~* $2)`,
        [acc, TRANSCEIVER_EVIDENCE.source],
      );
      const lineCards = [], stack = [], netMod = [];
      for (const p of rows.rows) {
        const n = p.name.toLowerCase();
        if (/line card/.test(n)) lineCards.push(p.id);
        else if (/stack(ing)? module/.test(n)) stack.push(p.id);
        else netMod.push(p.id);
      }
      if (lineCards.length) { const id = await ensureChild(modules, 'Line Cards'); await move({ id }, lineCards); stats.created.push(`Line Cards (${lineCards.length})`); }
      if (stack.length) { const id = await ensureChild(modules, 'Stacking Modules'); await move({ id }, stack); stats.created.push(`Stacking Modules (${stack.length})`); }
      if (netMod.length) { const id = await ensureChild(modules, 'Network Modules'); await move({ id }, netMod); stats.created.push(`Network Modules (${netMod.length})`); }
    }
  }

  // ---- Laptops ----
  const laptops = await topId('Laptops');
  if (laptops) {
    const inspiron = await ensureChild(laptops, 'Dell Inspiron Laptops');
    const vostro = await ensureChild(laptops, 'Dell Vostro Laptops');
    stats.created.push('Dell Inspiron Laptops', 'Dell Vostro Laptops');
    const rows = await pool.query(
      `SELECT id, name FROM "Product" WHERE "isActive" = true AND name ILIKE '%laptop%'`,
    );
    const toInspiron = [], toVostro = [];
    for (const p of rows.rows) {
      const n = p.name.toLowerCase();
      if (/inspiron/.test(n)) toInspiron.push(p.id);
      else if (/vostro/.test(n)) toVostro.push(p.id);
    }
    if (toInspiron.length) { await move({ id: inspiron }, toInspiron); stats.created.push(`Inspiron remap (${toInspiron.length})`); }
    if (toVostro.length) { await move({ id: vostro }, toVostro); stats.created.push(`Vostro remap (${toVostro.length})`); }
  }

  // ---- Report ----
  console.log('Created/updated children:', stats.created);
  console.log('Products moved:', stats.moved);
  const check = await pool.query(`
    SELECT c.name AS top,
           (SELECT COUNT(*)::int FROM "Category" k WHERE k."parentId" = c.id) AS children,
           (SELECT COUNT(*)::int FROM "Product" p WHERE p."categoryId" = ANY(ARRAY(
              SELECT c.id UNION SELECT k.id FROM "Category" k WHERE k."parentId" = c.id)) AND p."isActive" = true) AS products
    FROM "Category" c WHERE c."parentId" IS NULL ORDER BY c.name
  `);
  console.log('\nTOPS AFTER:');
  for (const t of check.rows) console.log(`${t.children} children, ${t.products} products  ${t.top}`);
  await pool.end();
})();
