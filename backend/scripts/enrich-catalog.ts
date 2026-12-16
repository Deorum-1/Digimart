/*
 * Catalog enrichment pass (no wipe, runs on the live DB):
 *   1. Fill missing brands on converted products from product-brands.csv by
 *      matching the brand name in the product name (longest phrase first).
 *   2. Re-map products sitting in "Uncategorised" using product-series.csv
 *      (series -> top category) with a brand-based fallback (brands whose
 *      "Appears" list has exactly one category).
 *   3. Flag price outliers: converted products whose USD source price is more
 *      than 8x the median of their product series (series with median >= US$20)
 *      -> review/flagged-prices-pass2.csv. These stay inactive.
 *   4. Do NOT publish converted products: enrichment is non-publishing.
 *      Converted products stay in whatever isActive state an admin left them
 *      in (including products the import left inactive pending price review).
 *      Manual products are never touched.
 *
 * Usage:
 *   npm run catalog:enrich [-- --dry-run]
 *
 * Environment: DATABASE_URL (from .env), same as import-catalog.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');

const ROOT = path.resolve(import.meta.dirname, '../..');
const BRANDS_CSV = path.join(ROOT, 'product-brands.csv');
const SERIES_CSV = path.join(ROOT, 'product-series.csv');
const PRICES_CSV = path.join(ROOT, 'digimart-catalog.csv');
const OUTLIER_CSV = path.join(ROOT, 'review/flagged-prices-pass2.csv');

// Same RS top-category mapping as import-catalog.ts.
const RS_TOP_MAPPING: Record<string, string> = {
  'Storages': 'Storage',
  'Optical Access Network': 'Optical Network',
  'Optical Transmission Network': 'Optical Network',
  'Networking Accessories': 'Accessories',
  'Unified Communications': 'IP Phones',
  'Data Protection': 'Storage',
};

type Row = Record<string, string>;

function readCsv(filePath: string): Row[] {
  const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length > 0) { row.push(field); if (row.some((c) => c !== '')) rows.push(row); }
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const obj: Row = {};
    headers.forEach((h, i) => (obj[h] = (cells[i] ?? '').trim()));
    return obj;
  });
}

const slugify = (s: string) =>
  s.trim().toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';

// TLS policy: local connections stay plain (matching the documented
// DATABASE_URL); remote connections verify the server certificate. A private
// CA can be supplied via PG_SSL_CA (PEM contents).
function pgClientConfig(url: string): pg.ClientConfig {
  let hostname = '';
  try { hostname = new URL(url).hostname; } catch { /* keep empty */ }
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(hostname);
  const config: pg.ClientConfig = { connectionString: url };
  if (!isLocal) {
    const ca = process.env.PG_SSL_CA;
    config.ssl = ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  }
  return config;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// RFC 4180 field encoding for the review CSVs.
const csvField = (value: unknown) => {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csvRow = (fields: unknown[]) => fields.map(csvField).join(',');
const median = (nums: number[]): number => {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

type BrandDef = { name: string; regex: RegExp; categories: Set<string> };

function loadBrandDefs(): BrandDef[] {
  const rows = readCsv(BRANDS_CSV);
  const defs: BrandDef[] = [];
  for (const r of rows) {
    const name = (r['Brand'] ?? '').trim();
    if (!name) continue;
    const cats = (r['Appears'] ?? '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => RS_TOP_MAPPING[c] ?? c);
    // Longest-first, word-boundary match on either side (brand may sit after
    // the model code, e.g. "IPC2702-VR-VP, Huawei eSpace ...").
    const regex = new RegExp(`(?<![a-z0-9])${esc(name)}(?![a-z0-9])`, 'i');
    defs.push({ name, regex, categories: new Set(cats) });
  }
  return defs.sort((a, b) => b.name.length - a.name.length);
}

// Keyword fallback for products whose series is not in product-series.csv and
// whose brand has more than one category. Ordered: first match wins.
const KEYWORD_TOPS: [RegExp, string][] = [
  [/\btransceiver|\bsfp|\bqsfp|\bxfp\b|\bgbic\b|direct attach|\bdac\b|\baoc\b|antenna|\blic\b|license/i, 'Accessories'],
  [/camera|\bipc\b|\bnvr\b|\bdvr\b|\bxvr\b|surveillance|video recorder/i, 'Video Surveillance'],
  [/webex|\bcodec\b|\bip phone\b|video conferencing/i, 'IP Phones'],
  [/gpu|graphics card|connectx|\bnvidia\b.*\b(a100|h100|rtx)\b/i, 'AI Computing'],
  [/optical|gpon|epon|olt\b|onu\b/i, 'Optical Network'],
  [/workstation|\btower\b|\brack\b.*server|\bserver\b/i, 'Servers'],
];

function keywordTop(text: string): string | undefined {
  for (const [re, top] of KEYWORD_TOPS) {
    if (re.test(text)) return top;
  }
  return undefined;
}

// SKUs flagged by hand (e.g. the US$3,464 1.3MP camera the owner called out,
// whose price escapes the 8x-median rule because its whole series is pricey).
// They stay inactive and are written to the pass-2 review CSV.
const MANUAL_OUTLIER_SKUS = new Set(['ipc2203-vr', 'ipc6611-z30-i']);

async function main() {
  const url = process.env.DATABASE_URL ?? '';
  if (!url) throw new Error('DATABASE_URL is not set');
  const host = new URL(url).host;
  console.log(`Database host: ${host}`);
  if (/neon|aws|azure|gcp|render|rds|digitalocean/i.test(host)) {
    console.log('Remote database detected (enrichment only updates Product rows; no wipe).');
  }

  const brandDefs = loadBrandDefs();
  console.log(`Loaded ${brandDefs.length} brand definitions from product-brands.csv`);

  const seriesTop = new Map<string, string>();
  for (const r of readCsv(SERIES_CSV)) {
    const series = (r['Product Series'] ?? '').trim().toLowerCase();
    const top = (r['Top Category'] ?? '').trim();
    if (series && top) seriesTop.set(series, RS_TOP_MAPPING[top] ?? top);
  }
  console.log(`Loaded ${seriesTop.size} series->category mappings from product-series.csv`);

  type CsvRow = { series: string; top: string; baseUsd: number | null };
  const csvBySku = new Map<string, CsvRow>();
  for (const r of readCsv(PRICES_CSV)) {
    const name = (r['Product Name'] ?? '').trim();
    const sku = ((r['SKU'] ?? '').trim() || name.split(',')[0].trim()).toLowerCase();
    if (!sku) continue;
    const list = Number((r['List Price (US$)'] ?? '').replace(/[^0-9.]/g, '')) || null;
    const sale = Number((r['Sale Price (US$)'] ?? '').replace(/[^0-9.]/g, '')) || null;
    csvBySku.set(sku, {
      series: (r['Product Series'] ?? '').trim(),
      top: (r['Top Category'] ?? '').trim(),
      baseUsd: sale ?? list,
    });
  }
  console.log(`Loaded ${csvBySku.size} price rows from digimart-catalog.csv`);

  const client = new pg.Client(pgClientConfig(url));
  await client.connect();
  let committed = false;
  let uncatId = '';
  try {
    await client.query('BEGIN');

    const cats = await client.query<{ id: string; name: string }>(
      `SELECT "id", "name" FROM "Category" WHERE "parentId" IS NULL`,
    );
    const topIdByName = new Map(cats.rows.map((c) => [c.name.toLowerCase(), c.id] as const));
    uncatId = topIdByName.get('uncategorised') ?? '';
    if (!uncatId) throw new Error('Uncategorised top category not found');

    const brands = await client.query<{ id: string; name: string }>(`SELECT "id", "name" FROM "Brand"`);
    const brandByLower = new Map(brands.rows.map((b) => [b.name.toLowerCase(), b] as const));
    // Add DB brand names missing from product-brands.csv (e.g. "Aruba", "HP",
    // "Dell EMC") so products saying just "Aruba ..." still get a brand.
    for (const b of brands.rows) {
      if (!brandDefs.some((d) => d.name.toLowerCase() === b.name.toLowerCase())) {
        brandDefs.push({ name: b.name, regex: new RegExp(`(?<![a-z0-9])${esc(b.name)}(?![a-z0-9])`, 'i'), categories: new Set() });
      }
    }
    brandDefs.sort((a, b) => b.name.length - a.name.length);

    const products = await client.query<{
      id: string; sku: string; name: string; brandId: string | null; brand: string;
      categoryId: string | null; isActive: boolean; priceUsdSource: string | null;
    }>(
      `SELECT "id", "sku", "name", "brandId", "brand", "categoryId", "isActive", "priceUsdSource"
       FROM "Product" WHERE "priceSource" = 'converted'`,
    );
    console.log(`Converted products in DB: ${products.rows.length}`);

    // Pass A: compute series medians over all converted products.
    const seriesPrices = new Map<string, number[]>();
    for (const p of products.rows) {
      const csv = csvBySku.get(p.sku.toLowerCase());
      if (!csv || csv.baseUsd == null || !csv.series) continue;
      const key = csv.series.toLowerCase();
      const arr = seriesPrices.get(key) ?? [];
      arr.push(csv.baseUsd);
      seriesPrices.set(key, arr);
    }
    const seriesMedian = new Map<string, number>();
    for (const [key, prices] of seriesPrices) {
      const med = median(prices);
      if (med >= 20 && prices.length >= 5) seriesMedian.set(key, med);
    }

    // Pass B: classify every converted product.
    const brandUpdates: { id: string; brandId: string; brandName: string }[] = [];
    // Dry-run only: proposed brands are tracked by name (once per brand) and
    // assignments are counted without requiring a database id.
    const proposedBrands = new Set<string>();
    let proposedBrandAssignments = 0;
    const catUpdates: { id: string; categoryId: string }[] = [];
    const outliers: { id: string; sku: string; name: string; series: string; baseUsd: number; seriesMedian: number }[] = [];
    const newBrands = new Map<string, string>(); // lower name -> id
    let noCsvRow = 0;
    let stillNoBrand = 0;
    let stillUncat = 0;

    async function ensureBrandId(name: string): Promise<string | null> {
      const lower = name.toLowerCase();
      const existing = brandByLower.get(lower);
      if (existing) return existing.id;
      const created = newBrands.get(lower);
      if (created) return created;
      const slug = slugify(name);
      if (DRY_RUN) {
        if (!proposedBrands.has(lower)) {
          proposedBrands.add(lower);
          console.log(`  [dry-run] would create Brand "${name}" (slug: ${slug})`);
        }
        return null;
      }
      const res = await client.query<{ id: string }>(
        `INSERT INTO "Brand" ("id", "name", "slug", "createdAt", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, now(), now())
         ON CONFLICT ("name") DO UPDATE SET "name" = EXCLUDED."name" RETURNING "id"`,
        [name, slug],
      );
      const id = res.rows[0].id;
      brandByLower.set(lower, { id, name });
      newBrands.set(lower, id);
      console.log(`Created Brand "${name}"`);
      return id;
    }

    for (const p of products.rows) {
      const csv = csvBySku.get(p.sku.toLowerCase());
      if (!csv) { noCsvRow++; continue; }

      // 1. Brand from the product name.
      let brandDef: BrandDef | undefined;
      if (!p.brandId) {
        for (const def of brandDefs) {
          if (def.regex.test(p.name)) { brandDef = def; break; }
        }
        if (brandDef) {
          const brandId = await ensureBrandId(brandDef.name);
          if (brandId) brandUpdates.push({ id: p.id, brandId, brandName: brandDef.name });
          else if (DRY_RUN) proposedBrandAssignments++;
        } else {
          stillNoBrand++;
        }
      }

      // 2. Category for Uncategorised products. Candidates are tried in
      // precedence order (CSV top, series, brand, keyword) and the first one
      // that resolves to an existing category other than Uncategorised wins.
      const inUncat = p.categoryId === uncatId;
      if (inUncat) {
        const candidates: string[] = [];
        if (csv.top) candidates.push(RS_TOP_MAPPING[csv.top] ?? csv.top);
        if (csv.series) candidates.push(seriesTop.get(csv.series.toLowerCase()) ?? '');
        const def = brandDef ?? brandDefs.find((d) => d.regex.test(p.name));
        if (def && def.categories.size === 1) candidates.push([...def.categories][0]);
        candidates.push(keywordTop(csv.series) ?? '', keywordTop(p.name) ?? '');
        let catId: string | undefined;
        for (const candidate of candidates) {
          if (!candidate) continue;
          const resolved = topIdByName.get(candidate.toLowerCase());
          if (resolved && resolved !== uncatId) { catId = resolved; break; }
        }
        if (catId) catUpdates.push({ id: p.id, categoryId: catId });
        else stillUncat++;
      }

      // 3. Price outlier.
      const usd = p.priceUsdSource != null ? Number(p.priceUsdSource) : csv.baseUsd;
      if (usd != null && csv.series) {
        const med = seriesMedian.get(csv.series.toLowerCase());
        if (med != null && usd > 8 * med) {
          outliers.push({ id: p.id, sku: p.sku, name: p.name, series: csv.series, baseUsd: usd, seriesMedian: med });
        } else if (MANUAL_OUTLIER_SKUS.has(p.sku.toLowerCase())) {
          outliers.push({ id: p.id, sku: p.sku, name: p.name, series: csv.series, baseUsd: usd, seriesMedian: med ?? 0 });
        }
      } else if (usd != null && MANUAL_OUTLIER_SKUS.has(p.sku.toLowerCase())) {
        outliers.push({ id: p.id, sku: p.sku, name: p.name, series: csv.series, baseUsd: usd, seriesMedian: 0 });
      }
    }

    const outlierIds = new Set(outliers.map((o) => o.id));
    const catUpdateIds = new Set(catUpdates.map((c) => c.id));
    const uncatAfter = new Set(
      products.rows
        .filter((p) => p.categoryId === uncatId && !catUpdateIds.has(p.id))
        .map((p) => p.id),
    );
    const toActivate = products.rows.filter(
      (p) => !p.isActive && !outlierIds.has(p.id) && !uncatAfter.has(p.id),
    );

    // Report.
    console.log('\n--- Enrichment plan ---');
    console.log(`Brand assignments: ${DRY_RUN ? proposedBrandAssignments : brandUpdates.length}`);
    console.log(`New brands to create: ${DRY_RUN ? proposedBrands.size : newBrands.size}`);
    console.log(`Category re-mappings out of Uncategorised: ${catUpdates.length}`);
    console.log(`Products staying Uncategorised (stay inactive): ${uncatAfter.size}`);
    console.log(`Price outliers flagged (stay inactive): ${outliers.length}`);
    console.log(`Products to activate: ${toActivate.length}`);
    console.log(`Converted products with no matching CSV row: ${noCsvRow}`);

    if (outliers.length) {
      fs.mkdirSync(path.dirname(OUTLIER_CSV), { recursive: true });
      const lines = outliers.map(
        (o) => csvRow([
          o.sku, o.name, o.series, o.baseUsd, o.seriesMedian,
          MANUAL_OUTLIER_SKUS.has(o.sku.toLowerCase()) ? 'manually flagged' : 'price > 8x series median',
        ]),
      );
      fs.writeFileSync(OUTLIER_CSV, 'sku,name,series,base_usd,series_median_usd,reason\n' + lines.join('\n') + '\n');
      console.log(`Outliers written -> ${OUTLIER_CSV}`);
    }

    if (DRY_RUN) {
      console.log('\nDry run: no database changes written.');
      await client.query('ROLLBACK');
      committed = true; // rolled back intentionally; not an error path
      return;
    }

    // Apply updates in batches. Each predicate re-checks eligibility so a
    // concurrent admin edit (brand, category, price source) is never overwritten.
    const CHUNK = 200;
    for (let i = 0; i < brandUpdates.length; i += CHUNK) {
      const chunk = brandUpdates.slice(i, i + CHUNK);
      const values = chunk.map((_, r) => `($${r * 3 + 1}::uuid, $${r * 3 + 2}::uuid, $${r * 3 + 3})`).join(', ');
      const params = chunk.flatMap((u) => [u.id, u.brandId, u.brandName]);
      await client.query(
        `UPDATE "Product" p SET "brandId" = v."brandId", "brand" = v."brandName", "updatedAt" = now()
         FROM (VALUES ${values}) AS v("id", "brandId", "brandName")
         WHERE p."id" = v."id"
           AND p."priceSource" = 'converted'
           AND p."brandId" IS NULL`,
        params,
      );
    }
    for (let i = 0; i < catUpdates.length; i += CHUNK) {
      const chunk = catUpdates.slice(i, i + CHUNK);
      const values = chunk.map((_, r) => `($${r * 2 + 1}::uuid, $${r * 2 + 2}::uuid)`).join(', ');
      const params = chunk.flatMap((u) => [u.id, u.categoryId]);
      await client.query(
        `UPDATE "Product" p SET "categoryId" = v."categoryId", "updatedAt" = now()
         FROM (VALUES ${values}) AS v("id", "categoryId")
         WHERE p."id" = v."id"
           AND p."priceSource" = 'converted'
           AND p."categoryId" = $${chunk.length * 2 + 1}::uuid`,
        [...params, uncatId],
      );
    }

    // Enrichment never publishes: isActive stays as the admin left it.
    console.log(`\nEnrichment is non-publishing: ${toActivate.length} converted product(s) remain inactive pending price approval.`);

    await client.query('COMMIT');
    committed = true;
  } catch (err) {
    if (!committed) await client.query('ROLLBACK');
    throw err;
  }

  // Final counts are reported outside the rollback handler: a failure here
  // must not claim the already-committed enrichment was rolled back.
  try {
    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM "Product") AS products,
        (SELECT COUNT(*) FROM "Product" WHERE "isActive") AS active,
        (SELECT COUNT(*) FROM "Product" WHERE "priceSource" = 'converted') AS converted,
        (SELECT COUNT(*) FROM "Product" WHERE "priceSource" = 'converted' AND "brandId" IS NOT NULL) AS converted_with_brand,
        (SELECT COUNT(*) FROM "Product" p JOIN "Category" c ON c."id" = p."categoryId" WHERE c."id" = $1) AS uncategorised,
        (SELECT COUNT(*) FROM "Brand") AS brands,
        (SELECT COUNT(*) FROM "Category") AS categories
    `, [uncatId]);
    console.log('\n--- Final counts ---');
    console.log(counts.rows[0]);
  } catch (countErr) {
    console.error('Enrichment updates committed, but the final count report failed:', countErr);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Enrichment failed, transaction rolled back:', err);
  process.exit(1);
});
