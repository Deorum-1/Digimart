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

// PostgreSQL word boundaries: \m = start of word, \M = end of word. A JS-style
// \b is interpreted as backspace by PostgreSQL, so it is not used here.
const TRANSCEIVER_EVIDENCE = /transceiver|\msfp|\mqsfp|\mxfp|\mgbic|\mdac\M|\maoc\M|direct attach|twinax/i;

(async () => {
  const stats = { created: [], moved: {} };
  const move = async (bucket, entries) => {
    if (!entries.length) return;
    // Only move products whose category is still the one they were selected
    // from; a concurrent reclassification must not be overwritten.
    const ids = entries.map((entry) => entry.id);
    const fromIds = [...new Set(entries.map((entry) => entry.categoryId))];
    const result = await pool.query(
      `UPDATE "Product" SET "categoryId" = $1, "updatedAt" = now()
       WHERE id = ANY($2) AND "categoryId" = ANY($3)`,
      [bucket.id, ids, fromIds],
    );
    const moved = result.rowCount ?? 0;
    if (moved > 0) stats.moved[bucket] = (stats.moved[bucket] ?? 0) + moved;
    return moved;
  };

  // ---- Transceivers ----
  const trans = await topId('Transceivers');
  if (trans) {
    const acc = await topId('Accessories');
    const children = await pool.query(`SELECT id FROM "Category" WHERE "parentId" = $1`, [trans]);
    const childIds = children.rows.map((row) => row.id);
    const params = [TRANSCEIVER_EVIDENCE.source];
    // Direct members of Transceivers plus matching Accessories rows, excluding
    // anything already filed under one of Transceivers' children.
    let selector = `SELECT id, name, "categoryId" FROM "Product" WHERE "isActive" = true AND name ~* $1`;
    if (acc) {
      selector += ` AND ("categoryId" = $2 OR "categoryId" = $3)`;
      params.push(acc, trans);
    } else {
      selector += ` AND "categoryId" = $2`;
      params.push(trans);
    }
    if (childIds.length) {
      selector += ` AND NOT ("categoryId" = ANY($4::uuid[]))`;
      params.push(childIds);
    }
    const source = await pool.query(selector, params);
    const buckets = new Map();
    for (const p of source.rows) {
      const bucketName = transceiverBucket(p.name);
      if (!buckets.has(bucketName)) buckets.set(bucketName, []);
      buckets.get(bucketName).push({ id: p.id, categoryId: p.categoryId });
    }
    for (const [bucketName, entries] of buckets) {
      const childId = await ensureChild(trans, bucketName);
      const moved = await move({ id: childId }, entries);
      stats.created.push(`${bucketName} (${moved} products)`);
    }
  }

  // ---- Modules & Cards ----
  const modules = await topId('Modules & Cards');
  if (modules) {
    const acc = await topId('Accessories');
    const moduleChildren = await pool.query(`SELECT id FROM "Category" WHERE "parentId" = $1`, [modules]);
    const moduleChildIds = moduleChildren.rows.map((row) => row.id);
    const moduleParams = [TRANSCEIVER_EVIDENCE.source];
    // Direct members of Modules & Cards plus matching Accessories rows, but
    // never products already filed under one of Modules & Cards' children.
    let moduleSelector = `SELECT id, name, "categoryId" FROM "Product"
         WHERE "isActive" = true
           AND (name ILIKE '%line card%' OR name ILIKE '%module%')
           AND NOT (name ~* $1)`;
    if (acc) {
      moduleSelector += ` AND ("categoryId" = $2 OR "categoryId" = $3)`;
      moduleParams.push(acc, modules);
    } else {
      moduleSelector += ` AND "categoryId" = $2`;
      moduleParams.push(modules);
    }
    if (moduleChildIds.length) {
      moduleSelector += ` AND NOT ("categoryId" = ANY($4::uuid[]))`;
      moduleParams.push(moduleChildIds);
    }
    const rows = await pool.query(moduleSelector, moduleParams);
    const lineCards = [], stack = [], netMod = [];
    for (const p of rows.rows) {
      const entry = { id: p.id, categoryId: p.categoryId };
      const n = p.name.toLowerCase();
      if (/line card/.test(n)) lineCards.push(entry);
      else if (/stack(ing)? module/.test(n)) stack.push(entry);
      else netMod.push(entry);
    }
    if (lineCards.length) { const id = await ensureChild(modules, 'Line Cards'); const moved = await move({ id }, lineCards); stats.created.push(`Line Cards (${moved})`); }
    if (stack.length) { const id = await ensureChild(modules, 'Stacking Modules'); const moved = await move({ id }, stack); stats.created.push(`Stacking Modules (${moved})`); }
    if (netMod.length) { const id = await ensureChild(modules, 'Network Modules'); const moved = await move({ id }, netMod); stats.created.push(`Network Modules (${moved})`); }
  }

  // ---- Laptops ----
  const laptops = await topId('Laptops');
  if (laptops) {
    const inspiron = await ensureChild(laptops, 'Dell Inspiron Laptops');
    const vostro = await ensureChild(laptops, 'Dell Vostro Laptops');
    stats.created.push('Dell Inspiron Laptops', 'Dell Vostro Laptops');
    // Only direct members of Laptops that look like laptop models; accessories
    // (chargers, docks, covers) are left in their own categories.
    const rows = await pool.query(
      `SELECT id, name, "categoryId" FROM "Product"
       WHERE "isActive" = true
         AND "categoryId" = $1
         AND name ILIKE '%laptop%'
         AND name ~* '(inspiron|vostro|latitude|thinkpad|elitebook|probook|notebook)'`,
      [laptops],
    );
    const toInspiron = [], toVostro = [];
    for (const p of rows.rows) {
      const entry = { id: p.id, categoryId: p.categoryId };
      const n = p.name.toLowerCase();
      if (/inspiron/.test(n)) toInspiron.push(entry);
      else if (/vostro/.test(n)) toVostro.push(entry);
    }
    if (toInspiron.length) { const moved = await move({ id: inspiron }, toInspiron); stats.created.push(`Inspiron remap (${moved})`); }
    if (toVostro.length) { const moved = await move({ id: vostro }, toVostro); stats.created.push(`Vostro remap (${moved})`); }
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
