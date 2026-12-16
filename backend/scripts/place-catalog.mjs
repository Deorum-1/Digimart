/**
 * Place products that the catalog import left in "Uncategorised" or without a
 * brand, using keyword rules on the product name/SKU. Idempotent: already
 * placed products are skipped.
 *
 * Usage:
 *   node scripts/place-catalog.cjs [--dry-run]
 */
import 'dotenv/config';
import pg from 'pg';

const DRY_RUN = process.argv.includes('--dry-run');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

// ---------- helpers ----------

const cats = {};
for (const row of (await client.query(`select id, slug from "Category"`)).rows) cats[row.slug] = row.id;

async function ensureBrand(name, slug) {
  const found = await client.query(`select id from "Brand" where slug = $1`, [slug]);
  if (found.rows.length > 0) return found.rows[0].id;
  if (DRY_RUN) return `(new brand ${slug})`;
  const created = await client.query(
    `insert into "Brand" (id, name, slug, "createdAt", "updatedAt")
     values (gen_random_uuid(), $1, $2, now(), now()) returning id`,
    [name, slug],
  );
  return created.rows[0].id;
}

const stats = { categorised: 0, branded: 0, unplacedCat: 0, unplacedBrand: 0 };
const leftCat = [];
const leftBrand = [];

// ---------- category rules (first match wins; keyword -> category slug) ----------

const CATEGORY_RULES = [
  [/inspiron|vostro|latitude|thinkpad|elitebook|probook|laptop|notebook|desktop/i, (p) => {
    if (/inspiron/i.test(p.name)) return 'dell-inspiron-laptops';
    if (/vostro/i.test(p.name)) return 'dell-vostro-laptops';
    return 'laptops';
  }],
  [/smartax|\bmdu\b|\bolt\b|gpon|epon/i, () => 'optical-network'],
  [/clearpass|airwave/i, () => 'network-management'],
  [/airfiber|wireless bridge|wireless cpe|wireless gateway|ac controller|poE controller/i, (p) => {
    if (/foredge/i.test(p.name)) return 'foredge-wireless';
    return 'wireless-bridges';
  }],
  [/smartphone|android phone|iphone/i, () => 'smartphones'],
  [/aironet|access point|zoneflex|mesh extender|wi-?fi|802\.11|wireless ap|unifi/i, (p) => {
    if (/ruckus/i.test(p.name)) return 'ruckus-wireless-aps';
    if (/cisco|catalyst|aironet|meraki/i.test(p.name)) return 'cisco-wireless';
    if (/extreme/i.test(p.name)) return 'extreme-wireless';
    if (/huawei/i.test(p.name)) return 'huawei-wireless';
    if (/ubiquiti|unifi/i.test(p.name)) return 'ubiquiti-wireless';
    return 'wireless-indoor-aps';
  }],
  [/meraki mx|mx67|mx68|mx75|mx85/i, () => 'firewalls'],
  [/patch cord|patch cable|fiber optic cable|fiber cable|mpo|odu-|odf|fanout|cassette|pigtail|transceiver|sfp|qsfp|dac cable/i, () => 'transceivers'],
  [/disk enclosure|storage|nas|san\b|dpu|storage controller|nvme|ssd|hdd|hard drive/i, (p) => {
    if (/bluefield|controller/i.test(p.name)) return 'storage-controllers';
    if (/huawei/i.test(p.name)) return 'huawei-storages';
    if (/dell|emc/i.test(p.name)) return 'dell-storages';
    if (/hpe|hp\b/i.test(p.name)) return 'hpe-storages';
    return 'storage';
  }],
  [/router|mx960|mx series|ctp\d|chassis.*juniper|juniper.*chassis/i, () => 'routers'],
  [/firewall|firepower|fortigate|sonicwall|next-generation firewall/i, () => 'firewalls'],
  [/switch/i, () => 'switches'],
  [/ip phone|voip phone/i, () => 'ip-phones'],
  [/camera|nvr|dvr|video surveillance|surveillance/i, () => 'video-surveillance'],
  [/power supply|psu/i, () => 'power-supplies'],
  [/cpu|xeon|processor|line card|modular carrier card|modular processing card|modular storage card|interface module|network module|series mic|ms-mic|\bmic\b/i, () => 'modules-cards'],
  [/mounting bracket|bracket|injector|antenna|accessory|cable|adapter/i, () => 'cables-other-accessories'],
];

// ---------- brand rules ----------

const BRAND_RULES = [
  // The importer generates "cisco-meraki" when no explicit slug is supplied,
  // so resolve Meraki products to that brand (creating it if needed).
  [/meraki|^cis:mx/i, () => ({ brand: 'Cisco Meraki', slug: 'cisco-meraki' })],
  [/(^|\W)(er-|es-|uap-|us-|edgerouter|edgeswitch|unifi)/i, () => ({ brand: 'Ubiquiti', slug: 'ubiquiti' })],
  [/\d{6}-b21/i, () => ({ brand: 'HPE', slug: 'hpe' })],
  [/neutral|generic|^default|mpo|odu-|odf|ampof|ampom/i, () => ({ brand: 'Neutral', slug: 'neutral' })],
];

// ---------- run ----------

const uncategorised = (
  await client.query(
    `select p.id, p.sku, p.name from "Product" p join "Category" c on c.id = p."categoryId"
     where c.slug = 'uncategorised'`,
  )
).rows;

for (const p of uncategorised) {
  let slug = null;
  for (const [pattern, resolver] of CATEGORY_RULES) {
    if (pattern.test(p.name) || pattern.test(p.sku)) { slug = resolver(p); break; }
  }
  if (slug && cats[slug]) {
    stats.categorised++;
    if (!DRY_RUN) {
      await client.query(`update "Product" set "categoryId" = $1 where id = $2`, [cats[slug], p.id]);
    }
  } else {
    stats.unplacedCat++;
    leftCat.push(`${p.sku} | ${p.name.slice(0, 70)}`);
  }
}

const neutralId = await ensureBrand('Neutral', 'neutral');
const noBrand = (await client.query(`select id, sku, name from "Product" where "brandId" is null`)).rows;

for (const p of noBrand) {
  let match = null;
  for (const [pattern, resolver] of BRAND_RULES) {
    if (pattern.test(p.name) || pattern.test(p.sku)) { match = resolver(p); break; }
  }
  if (match) {
    const brandId = match.slug === 'neutral' ? neutralId
      : (await ensureBrand(match.brand, match.slug));
    if (brandId) {
      stats.branded++;
      if (!DRY_RUN) {
        await client.query(
          `update "Product" set "brandId" = $1, brand = $2 where id = $3`,
          [brandId, match.brand, p.id],
        );
      }
      continue;
    }
  }
  stats.unplacedBrand++;
  leftBrand.push(`${p.sku} | ${p.name.slice(0, 70)}`);
}

// ---------- report ----------

console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'APPLIED'}`);
console.log(`Categorised: ${stats.categorised}, still unplaced: ${stats.unplacedCat}`);
console.log(`Branded: ${stats.branded}, still unplaced: ${stats.unplacedBrand}`);
if (leftCat.length > 0) {
  console.log('--- Still uncategorised ---');
  for (const line of leftCat) console.log(' ' + line);
}
if (leftBrand.length > 0) {
  console.log('--- Still no brand ---');
  for (const line of leftBrand) console.log(' ' + line);
}

await client.end();
