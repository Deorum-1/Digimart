/**
 * Catalog import from digimart-catalog.xlsx.
 *
 * Sheets used:
 *   Categories              - category tree (parents first, then sub-categories)
 *   Brands                  - brand list (slug generated when missing, logo URLs merged)
 *   Products                - curated products, prices already in NGN (price_source = manual)
 *   RS Product Categories   - category NAMES only, expands the tree under matching tops
 *   RS Brands               - adds brand names missing from the Brands sheet
 *   RS Product Prices       - extra products, US$ prices converted to NGN (price_source = converted,
 *                             imported inactive). Skipped with a notice when the sheet is absent.
 *
 * Usage:
 *   npm run catalog:import [-- --dry-run] [-- --confirm-wipe] [-- --file path/to.xlsx]
 *
 * Replacement empties only the catalog tables (Category, Brand, Product and the
 * catalog rows attached to them) and never deletes Order, Payment, Cart or
 * Invoice rows. Pass --replace (on top of --confirm-wipe for non-local
 * databases) to also clear commerce tables when that history is disposable.
 *
 * Environment:
 *   USD_NGN_RATE   - default 1365
 *   MARKUP_PERCENT - default 0
 *   VAT_PERCENT    - default 0
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import pg from 'pg';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const CONFIRM_WIPE = args.includes('--confirm-wipe');
const REPLACE_ALL = args.includes('--replace');
const fileArgIdx = args.indexOf('--file');
const XLSX_PATH = fileArgIdx >= 0 ? args[fileArgIdx + 1] : path.resolve(import.meta.dirname, '../../digimart-catalog.xlsx');
const BACKUP_DIR = path.resolve(import.meta.dirname, '../../backup');
const FLAGGED_CSV = path.resolve(import.meta.dirname, '../../review/flagged-prices.csv');

// Conversion settings are validated before any review artifact, backup or
// catalog write happens. Unset values keep the documented defaults; zero,
// negative and non-finite values are rejected.
function positiveSetting(name: string, fallback: number) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    console.error(`Invalid ${name}="${raw}": must be a finite positive number.`);
    process.exit(1);
  }
  return value;
}
function nonNegativeSetting(name: string, fallback: number) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    console.error(`Invalid ${name}="${raw}": must be a finite number >= 0.`);
    process.exit(1);
  }
  return value;
}

const USD_NGN_RATE = positiveSetting("USD_NGN_RATE", 1365);
const MARKUP_PERCENT = nonNegativeSetting("MARKUP_PERCENT", 0);
const VAT_PERCENT = nonNegativeSetting("VAT_PERCENT", 0);

type Row = Record<string, string>;

// Minimal RFC 4180 CSV parser for the separately exported "RS Product Prices" sheet.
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

// RS top category -> existing Digimart top category. Unmatched RS tops become new top categories.
const RS_TOP_MAPPING: Record<string, string> = {
  'Storages': 'Storage',
  'Optical Access Network': 'Optical Network',
  'Optical Transmission Network': 'Optical Network',
  'Networking Accessories': 'Accessories',
  'Unified Communications': 'IP Phones',
  'Data Protection': 'Storage',
};

// Category mistakes in the Products sheet: SKU -> correct category path.
const CATEGORY_FIXES: Record<string, string> = {
  'TPL-SG1024D': 'Switches',
  'UBI-USW-LITE-8POE': 'Switches',
  'MTK-HAPAX3': 'Routers',
  'TPL-EAP245': 'Wireless > Indoor Access Points',
  'UBI-U6-ENT': 'Wireless > Indoor Access Points',
  'UBI-U6-PRO': 'Wireless > Indoor Access Points',
};

// Tables the catalog replacement is allowed to empty, in dependency-safe delete
// order (children before parents). A table is only wiped if no live row outside
// this set depends on it — for example Product rows referenced by OrderItem are
// left alone instead of cascading, because commerce history must never be lost.
// `database.md` explicitly excludes orders, payments, carts and users.
const CATALOG_WIPE_ALLOWLIST = new Set([
  'ProductMedia', 'ProductSpecification', 'ProductVariant', 'ProductRelation',
  'Review', 'RecentlyViewedProduct', 'WishlistItem', 'CompareItem',
  'StockReservation', 'InventoryMovement', 'InventoryBalance',
  'SupplierProduct', 'PurchaseOrderItem', 'PriceListItem',
  'Product', 'Category', 'Brand',
]);
const WIPE_TABLES = [...CATALOG_WIPE_ALLOWLIST];

// Commerce tables: wiped only when the operator explicitly passes --replace
// after reviewing that their history is disposable. Never touched by default.
const COMMERCE_WIPE_ALLOWLIST = new Set([
  'CartItem', 'Cart', 'GuestCartItem', 'GuestCart',
  'OrderItem', 'Order', 'Payment', 'Refund', 'Invoice', 'ShipmentItem', 'Shipment',
  'RmaExchange', 'Rma',
]);

const slugify = (s: string) =>
  s.trim().toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';

const yn = (v: string | undefined) => (v ?? '').trim().toLowerCase() === 'yes';
const clean = (v: ExcelJS.CellValue) => (v == null ? '' : String(v).trim());

function readSheet(wb: ExcelJS.Workbook, name: string): Row[] {
  const ws = wb.getWorksheet(name);
  if (!ws) return [];
  const rows: Row[] = [];
  let headers: string[] = [];
  ws.eachRow((row, n) => {
    const values = (row.values as ExcelJS.CellValue[]) ?? [];
    // row.values is 1-based with a hole at index 0
    const cells: string[] = [];
    for (let i = 1; i <= headers.length || i < values.length; i++) cells.push(clean(values[i]));
    if (n === 1) {
      headers = cells.map((h) => h.trim());
      return;
    }
    if (cells.every((c) => c === '')) return;
    const obj: Row = {};
    headers.forEach((h, i) => (obj[h] = cells[i] ?? ''));
    rows.push(obj);
  });
  return rows;
}

function pick(row: Row, ...names: string[]): string {
  for (const n of names) {
    const key = Object.keys(row).find((k) => k.trim().toLowerCase() === n.toLowerCase());
    if (key && row[key] !== '') return row[key].trim();
  }
  return '';
}

type CategoryPlan = { name: string; slug: string; parentName: string | null; description: string; imageUrl: string; active: boolean };
type BrandPlan = { name: string; slug: string; logoUrl: string; description: string };
type ProductPlan = {
  sku: string; name: string; brandName: string; mpn: string; categoryPath: string;
  condition: string; priceNgn: number; stock: number; active: boolean; imageUrl: string;
  source: 'manual' | 'converted'; priceUsdSource: number | null; sheet: string;
};

function planCategories(wb: ExcelJS.Workbook) {
  const rows = readSheet(wb, 'Categories');
  const tops: CategoryPlan[] = [];
  const subs: CategoryPlan[] = [];
  for (const r of rows) {
    const name = pick(r, 'Category');
    if (!name) continue;
    const parent = pick(r, 'Parent');
    const plan: CategoryPlan = {
      name,
      slug: pick(r, 'Slug') || slugify(name),
      parentName: parent || null,
      description: pick(r, 'Description'),
      imageUrl: pick(r, 'Image URL'),
      active: yn(pick(r, 'Active')) || pick(r, 'Active') === '',
    };
    (parent ? subs : tops).push(plan);
  }
  return { tops, subs };
}

function planBrands(wb: ExcelJS.Workbook) {
  const rows = readSheet(wb, 'Brands');
  const brands: BrandPlan[] = [];
  for (const r of rows) {
    const name = pick(r, 'Brand');
    if (!name) continue;
    const logoUrl = pick(r, 'Database Logo URL') || pick(r, 'Website Logo URL');
    brands.push({ name, slug: pick(r, 'Slug') || slugify(name), logoUrl, description: pick(r, 'Description') });
  }
  // RS Brands: only add names missing from the Brands sheet.
  const known = new Set(brands.map((b) => b.name.toLowerCase()));
  for (const r of readSheet(wb, 'RS Brands')) {
    const name = pick(r, 'Brand');
    if (name && !known.has(name.toLowerCase())) {
      known.add(name.toLowerCase());
      brands.push({ name, slug: slugify(name), logoUrl: '', description: '' });
    }
  }
  return brands;
}

// Parse a formatted NGN amount. Accepts things like "1,200.00", "₦2 500"
// and "1200"; rejects values with no digits (e.g. "TBD"), negatives and
// other malformed text instead of letting them silently become zero.
function parseNgnPrice(rawValue: string): number | null {
  const text = rawValue.trim();
  if (!text) return null;
  if (text.startsWith('-') || /\d\s*-\s*$/.test(text) || /\d\s*-\s*\d/.test(text)) return null;
  // Allow only digits that form one number (groups may contain commas, spaces,
  // apostrophes or dots) with an optional currency symbol and decimal part.
  const compact = text
    .replace(/^[₦$]\s*/u, '')
    .replace(/[,\s']/g, '')
    .replace(/[₦$]/gu, '');
  if (!/^\d+(\.\d+)?$/.test(compact)) return null;
  const value = Number(compact);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

function planProducts(wb: ExcelJS.Workbook, rejected: string[]) {
  const products: ProductPlan[] = [];
  for (const r of readSheet(wb, 'Products')) {
    const name = pick(r, 'Product');
    const sku = pick(r, 'SKU');
    const priceRaw = pick(r, 'Price (NGN)');
    if (!sku || !name || !priceRaw) {
      rejected.push(`Products sheet: missing ${[!sku && 'SKU', !name && 'name', !priceRaw && 'price'].filter(Boolean).join(', ')} -> ${JSON.stringify(r).slice(0, 160)}`);
      continue;
    }
    const price = parseNgnPrice(priceRaw);
    if (price == null) {
      rejected.push(`Products sheet: unparseable price "${priceRaw}" for SKU ${sku}`);
      continue;
    }
    let categoryPath = pick(r, 'Category Path');
    const fix = CATEGORY_FIXES[sku];
    if (fix) categoryPath = fix;
    products.push({
      sku, name,
      brandName: pick(r, 'Brand'),
      mpn: pick(r, 'Manufacturer Part Number'),
      categoryPath,
      condition: pick(r, 'Condition') || 'NEW',
      priceNgn: price,
      stock: Number(pick(r, 'Stock') || 0) || 0,
      active: pick(r, 'Active') === '' ? true : yn(pick(r, 'Active')),
      imageUrl: pick(r, 'Image URL'),
      source: 'manual',
      priceUsdSource: null,
      sheet: 'Products',
    });
  }
  return products;
}

function planRsCategoryExpansion(wb: ExcelJS.Workbook) {
  const rows = readSheet(wb, 'RS Product Categories');
  const subsByTop = new Map<string, string[]>();
  const topsInOrder: string[] = [];
  for (const r of rows) {
    const top = pick(r, 'Top Category');
    const sub = pick(r, 'Product Type / Sub-category');
    if (!top || !sub) continue;
    if (!subsByTop.has(top)) {
      subsByTop.set(top, []);
      topsInOrder.push(top);
    }
    subsByTop.get(top)!.push(sub);
  }
  return { topsInOrder, subsByTop };
}

// --- Step 6: RS Product Prices ---

function roundTo500(n: number) {
  return Math.round(n / 500) * 500;
}

// RFC 4180 field encoding for the review CSVs.
function csvField(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
function csvRow(fields: unknown[]): string {
  return fields.map(csvField).join(',');
}

function planRsPrices(wb: ExcelJS.Workbook, rejected: string[], flagged: string[], report: string[]) {
  let prices = readSheet(wb, 'RS Product Prices');
  let sourceName = 'RS Product Prices sheet';
  if (prices.length === 0) {
    // Fall back to a separately exported CSV in the project root.
    const csvIdx = args.indexOf('--prices-file');
    const candidates = [
      csvIdx >= 0 ? args[csvIdx + 1] : null,
      path.resolve(import.meta.dirname, '../../RS-Product-Prices.csv'),
      path.resolve(import.meta.dirname, '../../digimart-catalog.csv'),
    ].filter(Boolean) as string[];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        prices = readCsv(candidate);
        sourceName = candidate;
        break;
      }
    }
  }
  if (prices.length === 0) {
    report.push('RS Product Prices not found (no sheet in the workbook and no RS-Product-Prices.csv in the project root) - step 6 skipped.');
    return { products: [] as ProductPlan[], skippedNoPrice: 0, uncategorised: 0, noBrand: 0 };
  }
  report.push(`RS Product Prices source: ${sourceName} (${prices.length} rows)`);
  // series -> top category, used to resolve rows without a Top Category
  const seriesTop = new Map<string, string>();
  for (const r of readSheet(wb, 'RS Product Series')) {
    const series = pick(r, 'Product Series');
    const top = pick(r, 'Top Category');
    if (series && top) seriesTop.set(series.toLowerCase(), top);
  }
  const brandNames = [...planBrands(wb).map((b) => b.name)].sort((a, b) => b.length - a.length);
  const lowerBrands = brandNames.map((b) => [b, b.toLowerCase()] as const);

  const bySku = new Map<string, ProductPlan & { rowNo: number }>();
  let skippedNoPrice = 0;
  let uncategorised = 0;
  let noBrand = 0;

  prices.forEach((r, idx) => {
    const name = pick(r, 'Product Name');
    const skuSheet = pick(r, 'SKU');
    const sku = skuSheet || (name.split(',')[0] || '').trim();
    const listRaw = pick(r, 'List Price (US$)');
    const saleRaw = pick(r, 'Sale Price (US$)');
    const list = Number((listRaw || '').replace(/[^0-9.]/g, '')) || null;
    const sale = Number((saleRaw || '').replace(/[^0-9.]/g, '')) || null;
    const baseUsd = sale ?? list;
    if (!name || !sku) {
      rejected.push(`RS Product Prices row ${idx + 2}: missing ${[!sku && 'SKU/model code', !name && 'name'].filter(Boolean).join(', ')} -> ${JSON.stringify(r).slice(0, 160)}`);
      return;
    }
    if (baseUsd == null) {
      skippedNoPrice++;
      rejected.push(`RS Product Prices row ${idx + 2} (${sku}): no List Price and no Sale Price - skipped`);
      return;
    }
    if ((sale != null && list != null && sale > list) || baseUsd > 100_000 || baseUsd < 1) {
      flagged.push(csvRow([
        sku, name, listRaw, saleRaw, baseUsd,
        (sale != null && list != null && sale > list) ? 'sale above list' : baseUsd > 100_000 ? 'price above US$100,000' : 'price below US$1',
      ]));
    }
    let top = pick(r, 'Top Category');
    if (!top) {
      const series = pick(r, 'Product Series');
      top = seriesTop.get(series.toLowerCase()) ?? '';
      if (!top) {
        // last resort: try the URL slug against known series
        const url = pick(r, 'Product URL').toLowerCase();
        for (const [s, t] of seriesTop) {
          if (s && url.includes(s.replace(/[^a-z0-9]+/g, '-'))) { top = t; break; }
        }
      }
      if (!top) {
        top = 'Uncategorised';
        uncategorised++;
      }
    }
    let brandName = '';
    const lowerName = name.toLowerCase();
    const lowerSeries = pick(r, 'Product Series').toLowerCase();
    for (const [orig, lower] of lowerBrands) {
      if (lowerName.startsWith(lower + ' ') || lowerName.startsWith(lower + ',') || lowerSeries.startsWith(lower + ' ')) {
        brandName = orig;
        break;
      }
    }
    if (!brandName) noBrand++;
    const plan: ProductPlan & { rowNo: number } = {
      sku, name, brandName,
      mpn: '',
      categoryPath: top,
      condition: 'NEW',
      priceNgn: roundTo500(baseUsd * USD_NGN_RATE * (1 + MARKUP_PERCENT / 100) * (1 + VAT_PERCENT / 100)),
      stock: 0,
      active: false,
      imageUrl: '',
      source: 'converted',
      priceUsdSource: baseUsd,
      sheet: 'RS Product Prices',
      rowNo: idx + 2,
    };
    const prev = bySku.get(sku);
    // de-duplicate by SKU, keeping the row that has a price
    if (!prev || (prev.priceUsdSource == null && plan.priceUsdSource != null)) bySku.set(sku, plan);
  });

  if (flagged.length) {
    fs.mkdirSync(path.dirname(FLAGGED_CSV), { recursive: true });
    fs.writeFileSync(FLAGGED_CSV, 'sku,name,list_price_usd,sale_price_usd,base_usd,reason\n' + flagged.join('\n') + '\n');
    report.push(`Flagged ${flagged.length} suspicious price rows -> ${FLAGGED_CSV}`);
  }
  return { products: [...bySku.values()], skippedNoPrice, uncategorised, noBrand };
}

// --- Backup ---

const sqlLiteral = (v: unknown): string => {
  if (v == null) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date) return `'${v.toISOString()}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
};

// Read the FK graph once so both the backup and the wipe use dependency order.
async function loadForeignKeys(client: pg.Client) {
  const fkRes = await client.query(
    `SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent
     FROM pg_constraint WHERE contype = 'f'`,
  );
  const edges = new Map<string, Set<string>>(); // parent -> children that reference it
  for (const r of fkRes.rows) {
    const child = r.child.replace(/^"?"|\"/g, '').replace('public.', '');
    const parent = r.parent.replace(/^"?"|\"/g, '').replace('public.', '');
    if (!edges.has(parent)) edges.set(parent, new Set());
    edges.get(parent)!.add(child);
  }
  return edges;
}

// Order `tables` so referenced (parent) tables come before referencing (child)
// tables, which is what a restore with foreign keys enabled requires.
function restoreOrder(tables: string[], edges: Map<string, Set<string>>): string[] {
  const include = new Set(tables);
  const ordered: string[] = [];
  const visited = new Set<string>();
  const visit = (table: string) => {
    if (visited.has(table)) return;
    visited.add(table);
    for (const parent of tables) {
      if (parent === table || !include.has(parent)) continue;
      if (edges.get(parent)?.has(table)) visit(parent);
    }
    ordered.push(table);
  };
  for (const table of tables) visit(table);
  return ordered;
}

async function backupTables(client: pg.Client, tables: string[], outFile: string) {
  const edges = await loadForeignKeys(client);
  const ordered = restoreOrder(tables, edges);
  const lines = [
    `-- Digimart catalog backup ${new Date().toISOString()}`,
    '-- Tables are emitted parents-first so this file can be replayed into an',
    '-- emptied database with foreign keys enabled. Self-referencing rows',
    '-- (Category.parentId) are written parent-first as well.',
    'BEGIN;',
  ];
  for (const t of ordered) {
    const res = await client.query(`SELECT * FROM "${t}"`);
    if (res.rows.length === 0) continue;
    const idCol = res.fields.find((f) => f.name === 'id')?.name ?? 'id';
    const idSet = new Set(res.rows.map((row) => row[idCol]));
    // Self-referencing rows (Category.parentId) must follow the row they point
    // to; place them in dependency order when the table references itself.
    const selfCols = res.fields
      .map((f) => f.name)
      .filter((name) => name !== idCol && res.rows.some((row) => row[name] != null && idSet.has(row[name])));
    let rows = res.rows;
    if (selfCols.length > 0) {
      const remaining = [...rows];
      const placed = new Set<string>();
      const sorted: typeof rows = [];
      for (let guard = 0; remaining.length > 0 && guard <= res.rows.length; guard++) {
        const next: typeof rows = [];
        let moved = false;
        for (const row of remaining) {
          const parent = selfCols.map((col) => row[col]).find((value) => value != null && idSet.has(value));
          if (parent == null || placed.has(parent)) {
            sorted.push(row);
            placed.add(row[idCol]);
            moved = true;
          } else {
            next.push(row);
          }
        }
        remaining.length = 0;
        remaining.push(...next);
        if (!moved) {
          sorted.push(...remaining);
          remaining.length = 0;
        }
      }
      rows = sorted;
    }
    lines.push(`-- ${t} (${rows.length} rows)`);
    const cols = res.fields.map((f) => `"${f.name}"`).join(', ');
    for (const row of rows) {
      lines.push(`INSERT INTO "${t}" (${cols}) VALUES (${res.fields.map((f) => sqlLiteral(row[f.name])).join(', ')});`);
    }
  }
  lines.push('COMMIT;');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, lines.join('\n') + '\n');
  return outFile;
}

// --- Wipe: topological delete over the allowlist, self-references first ---

// A table is only wiped when nothing outside the wipe set still references it.
// This keeps OrderItem -> Product, Payment -> Order and similar commerce
// references from cascading into history deletion.
async function wipeableTables(allow: Set<string>, edges: Map<string, Set<string>>) {
  const protectedBy = new Map<string, string>();
  for (const [parent, children] of edges) {
    if (!allow.has(parent)) continue;
    for (const child of children) {
      if (allow.has(parent) && !allow.has(child) && child !== parent) {
        protectedBy.set(parent, child);
      }
    }
  }
  const wipeable = new Set([...allow].filter((table) => !protectedBy.has(table)));
  return { wipeable, protectedBy };
}

async function wipeCatalog(client: pg.Client, report: string[], allow: Set<string>) {
  const edges = await loadForeignKeys(client);
  const { wipeable, protectedBy } = await wipeableTables(allow, edges);
  if (protectedBy.size > 0 && !REPLACE_ALL) {
    // Commerce rows (orders, carts, payments, ...) reference catalog rows.
    // Refuse to continue rather than leave a half-replaced catalog: this is
    // the stop-and-ask check database.md requires before touching commerce
    // history. Re-run with --replace only if that history is disposable.
    const details = [...protectedBy].map(([table, child]) => `${table} <- ${child}`).join(', ');
    throw new Error(
      `Refusing to replace the catalog: commerce data still references catalog rows (${details}). ` +
      'No rows were deleted. Use --replace to also clear commerce tables, or run against a database without order/cart history.',
    );
  }
  for (const [table, child] of protectedBy) {
    report.push(`${table} not wiped: referenced by ${child} (commerce data is preserved)`);
  }
  const deleted: string[] = [];
  const remaining = new Set(wipeable);
  // First pass: tables nothing (within the wipe set) references anymore.
  let progressed = true;
  while (remaining.size > 0 && progressed) {
    progressed = false;
    for (const t of [...remaining]) {
      const dependents = edges.get(t);
      const blocked = dependents ? [...dependents].some((d) => remaining.has(d)) : false;
      if (blocked) continue;
      const selfRef = await hasSelfReference(client, t);
      if (selfRef) {
        for (let i = 0; i < 10; i++) {
          const r = await client.query(`DELETE FROM "${t}" WHERE "${selfRef}" IS NOT NULL`);
          if (r.rowCount === 0) break;
        }
      }
      const r = await client.query(`DELETE FROM "${t}"`);
      deleted.push(`${t}: ${r.rowCount}`);
      remaining.delete(t);
      progressed = true;
    }
  }
  if (remaining.size > 0) throw new Error(`Could not order deletes for: ${[...remaining].join(', ')} (unexpected FK cycle)`);
  report.push(`Wiped tables: ${deleted.filter((d) => !d.endsWith(': 0')).join(', ') || 'none had rows'}`);
}

async function hasSelfReference(client: pg.Client, table: string): Promise<string | null> {
  const res = await client.query(
    `SELECT a.attname AS col FROM pg_constraint c
     JOIN pg_class rel ON rel.oid = c.conrelid
     JOIN unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord) ON true
     JOIN unnest(c.confkey) WITH ORDINALITY AS pk(attnum, ord) ON pk.ord = k.ord
     JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
     WHERE c.contype = 'f' AND rel.relname = $1
       AND c.conrelid = c.confrelid AND k.ord = 1`,
    [table],
  );
  return res.rows[0]?.col ?? null;
}

// --- Insert helpers ---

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

async function insertCategory(client: pg.Client, c: CategoryPlan, parentId: string | null): Promise<string> {
  const res = await client.query(
    `INSERT INTO "Category" ("id", "name", "slug", "parentId", "description", "imageUrl", "isActive", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, now(), now()) RETURNING "id"`,
    [c.name, c.slug, parentId, c.description || null, c.imageUrl || null, c.active],
  );
  return res.rows[0].id;
}

// Required worksheet headers. The RS worksheets stay optional.
const REQUIRED_SHEETS: Record<string, string[]> = {
  'Categories': ['Category'],
  'Brands': ['Brand'],
  'Products': ['Product', 'SKU', 'Price (NGN)'],
};

function validateWorkbook(wb: ExcelJS.Workbook): string[] {
  const problems: string[] = [];
  for (const [sheet, columns] of Object.entries(REQUIRED_SHEETS)) {
    const ws = wb.getWorksheet(sheet);
    if (!ws) {
      problems.push(`Required worksheet "${sheet}" is missing`);
      continue;
    }
    const headerRow = ws.getRow(1).values as ExcelJS.CellValue[];
    const headers = (headerRow ?? []).slice(1).map((value) => clean(value).toLowerCase());
    for (const column of columns) {
      if (!headers.includes(column.toLowerCase())) {
        problems.push(`Worksheet "${sheet}" is missing required column "${column}"`);
      }
    }
  }
  return problems;
}

async function main() {
  const report: string[] = [];
  const rejected: string[] = [];
  const flagged: string[] = [];

  // Safety gate: refuse destructive runs against production-looking databases.
  const url = process.env.DATABASE_URL ?? '';
  let host = 'unknown';
  try { host = new URL(url).hostname; } catch { /* handled below */ }
  const dbName = (() => { try { return new URL(url).pathname.replace(/^\//, ''); } catch { return 'unknown'; } })();
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host);
  if (!DRY_RUN && (process.env.NODE_ENV === 'production' || !isLocal) && !CONFIRM_WIPE) {
    console.error(`Refusing to wipe: database ${dbName} @ ${host} is not local and NODE_ENV=${process.env.NODE_ENV ?? 'unset'}. Pass --confirm-wipe to proceed.`);
    process.exit(1);
  }
  if (REPLACE_ALL && !DRY_RUN && (process.env.NODE_ENV === 'production' || !isLocal) && !CONFIRM_WIPE) {
    console.error('--replace requires --confirm-wipe on non-local or production databases.');
    process.exit(1);
  }
  if (!fs.existsSync(XLSX_PATH)) {
    console.error(`Workbook not found: ${XLSX_PATH}`);
    process.exit(1);
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(XLSX_PATH);

  const workbookProblems = validateWorkbook(wb);
  if (workbookProblems.length > 0) {
    console.error('Workbook validation failed; nothing was imported:');
    workbookProblems.forEach((problem) => console.error(`  - ${problem}`));
    process.exit(1);
  }

  const cats = planCategories(wb);
  const brands = planBrands(wb);
  const products = planProducts(wb, rejected);
  const rsCats = planRsCategoryExpansion(wb);
  const rsPrices = planRsPrices(wb, rejected, flagged, report);
  // Resolve SKU overlap before any write: the curated (manual) product wins and
  // each skipped RS row is reported, so the unique Product.sku constraint can
  // never abort the transaction.
  const curatedSkus = new Set(products.map((p) => p.sku));
  const keptRsProducts: ProductPlan[] = [];
  for (const rs of rsPrices.products) {
    if (curatedSkus.has(rs.sku)) {
      report.push(`RS product ${rs.sku} skipped: SKU already present in the Products sheet (curated row kept)`);
      continue;
    }
    keptRsProducts.push(rs);
  }
  const allProducts = [...products, ...keptRsProducts];

  console.log(`Workbook: ${XLSX_PATH}`);
  console.log(`Planned: ${cats.tops.length} top categories, ${cats.subs.length} sheet sub-categories, ${brands.length} brands, ${products.length} manual products`);
  console.log(`RS expansion: ${rsCats.topsInOrder.length} top categories, ${[...rsCats.subsByTop.values()].flat().length} sub-category names`);
  console.log(`RS Product Prices: ${keptRsProducts.length} converted products (${rsPrices.skippedNoPrice} without price, ${rsPrices.uncategorised} uncategorised, ${rsPrices.noBrand} without brand)`);
  if (report.length) report.forEach((r) => console.log('  ' + r));
  if (rejected.length) {
    console.log(`\nRejected rows (${rejected.length}):`);
    rejected.slice(0, 50).forEach((r) => console.log('  ' + r));
    if (rejected.length > 50) console.log(`  ... and ${rejected.length - 50} more`);
  }
  if (allProducts.length === 0) {
    console.error('No valid products were planned; refusing to replace the catalog.');
    process.exit(1);
  }
  if (DRY_RUN) {
    console.log('\nDry run - no changes written.');
    return;
  }

  // Backup and wipe run inside one transaction with the affected tables locked,
  // so the backup can never go stale between export and delete.
  const client = new pg.Client(pgClientConfig(url));
  await client.connect();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFile = path.join(BACKUP_DIR, `catalog-${stamp}.sql`);

  console.log(`Database: ${dbName} @ ${host}`);

  try {
    // Lock the tables being replaced so a concurrent admin write cannot make
    // the backup stale between export and wipe. Readers are unaffected.
    await client.query('BEGIN');
    const wipeAllowlist = REPLACE_ALL
      ? new Set([...CATALOG_WIPE_ALLOWLIST, ...COMMERCE_WIPE_ALLOWLIST])
      : CATALOG_WIPE_ALLOWLIST;
    const lockList = REPLACE_ALL ? [...wipeAllowlist] : [...CATALOG_WIPE_ALLOWLIST];
    await client.query(`LOCK TABLE ${lockList.map((t) => `"${t}"`).join(', ')} IN ACCESS EXCLUSIVE MODE`);
    const backupTarget = await backupTables(client, lockList, backupFile);
    console.log(`Backup written: ${backupTarget}`);
    if (REPLACE_ALL) {
      report.push('--replace passed: commerce tables (orders, carts, payments, invoices, shipments, RMAs) will also be cleared');
    }
    await wipeCatalog(client, report, wipeAllowlist);

    // Categories: tops first, then sheet subs, then the RS name expansion.
    const catIdByName = new Map<string, string>();
    const catIdBySlug = new Map<string, string>();
    const registerCategory = (id: string, name: string, slug: string) => {
      catIdByName.set(name.toLowerCase(), id);
      catIdBySlug.set(slug.toLowerCase(), id);
    };
    for (const t of cats.tops) registerCategory(await insertCategory(client, t, null), t.name, t.slug);
    for (const s of cats.subs) {
      const parentId = s.parentName ? catIdByName.get(s.parentName.toLowerCase()) : null;
      if (s.parentName && !parentId) { report.push(`Category "${s.name}": parent "${s.parentName}" not found - imported as top level`); }
      registerCategory(await insertCategory(client, s, parentId ?? null), s.name, s.slug);
    }
    for (const top of rsCats.topsInOrder) {
      const mappedName = RS_TOP_MAPPING[top] ?? top;
      let topId = catIdByName.get(mappedName.toLowerCase());
      if (!topId) {
        const topSlug = slugify(mappedName);
        topId = await insertCategory(client, { name: mappedName, slug: topSlug, parentName: null, description: '', imageUrl: '', active: true }, null);
        registerCategory(topId, mappedName, topSlug);
        report.push(`New top category from RS sheet: "${mappedName}"`);
      }
      for (const sub of rsCats.subsByTop.get(top) ?? []) {
        if (catIdByName.has(sub.toLowerCase())) continue;
        const subSlug = slugify(sub);
        if (catIdBySlug.has(subSlug)) {
          report.push(`RS sub-category "${sub}" skipped: slug "${subSlug}" already exists`);
          continue;
        }
        // Savepoint so an expected duplicate-slug conflict leaves the outer
        // transaction usable, instead of aborting it on the next statement.
        await client.query('SAVEPOINT rs_sub_category');
        try {
          const subId = await insertCategory(client, { name: sub, slug: subSlug, parentName: mappedName, description: '', imageUrl: '', active: true }, topId);
          await client.query('RELEASE SAVEPOINT rs_sub_category');
          registerCategory(subId, sub, subSlug);
        } catch (e: unknown) {
          await client.query('ROLLBACK TO SAVEPOINT rs_sub_category');
          await client.query('RELEASE SAVEPOINT rs_sub_category');
          const pgError = e as { code?: string; message?: string };
          if (pgError.code === '23505') {
            report.push(`RS sub-category "${sub}" skipped: duplicate slug "${subSlug}"`);
          } else {
            throw e;
          }
        }
      }
    }
    // Ensure "Uncategorised" exists for anything unplaceable.
    if (!catIdByName.has('uncategorised')) {
      const uncategorisedId = await insertCategory(client, { name: 'Uncategorised', slug: 'uncategorised', parentName: null, description: 'Products pending classification', imageUrl: '', active: true }, null);
      registerCategory(uncategorisedId, 'Uncategorised', 'uncategorised');
    }

    // Brands.
    const brandIdByName = new Map<string, string>();
    for (const b of brands) {
      const res = await client.query(
        `INSERT INTO "Brand" ("id", "name", "slug", "logoUrl", "description", "createdAt", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, $4, now(), now())
         ON CONFLICT ("name") DO UPDATE SET "slug" = EXCLUDED."slug"
         RETURNING "id"`,
        [b.name, b.slug, b.logoUrl || null, b.description || null],
      );
      brandIdByName.set(b.name.toLowerCase(), res.rows[0].id);
    }

    // Products (batched multi-row inserts: ~6k rows over a remote link).
    let imported = 0;
    const seenSlugs = new Set<string>();
    type Pending = { params: unknown[]; imageUrl: string };
    const pending: Pending[] = [];
    for (const p of allProducts) {
      // Resolve the product's category against imported names AND slugs, using
      // the same RS top-category mapping applied during category creation.
      const lookupCategory = (value: string): string | undefined => {
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const lower = trimmed.toLowerCase();
        return (
          catIdByName.get(lower) ??
          catIdBySlug.get(slugify(trimmed)) ??
          catIdBySlug.get(lower) ??
          catIdByName.get((RS_TOP_MAPPING[trimmed] ?? trimmed).toLowerCase()) ??
          catIdBySlug.get(slugify(RS_TOP_MAPPING[trimmed] ?? trimmed))
        );
      };
      let categoryId = lookupCategory(p.categoryPath);
      if (!categoryId && p.categoryPath.includes('>')) {
        const leaf = p.categoryPath.split('>').pop()!.trim();
        categoryId = lookupCategory(leaf);
      }
      if (!categoryId) categoryId = catIdByName.get('uncategorised')!;
      let brandId = brandIdByName.get(p.brandName.toLowerCase());
      if (!brandId && p.brandName) {
        const res = await client.query(
          `INSERT INTO "Brand" ("id", "name", "slug", "createdAt", "updatedAt") VALUES (gen_random_uuid(), $1, $2, now(), now())
           ON CONFLICT ("name") DO UPDATE SET "name" = EXCLUDED."name" RETURNING "id"`,
          [p.brandName, slugify(p.brandName || p.sku)],
        );
        brandId = res.rows[0].id as string;
        brandIdByName.set(p.brandName.toLowerCase(), brandId);
        report.push(`Brand "${p.brandName}" was not in the Brands sheet - created from product data`);
      }
      let slug = slugify(p.name);
      if (seenSlugs.has(slug)) slug = `${slug}-${slugify(p.sku)}`;
      while (seenSlugs.has(slug)) slug = `${slug}-x`;
      seenSlugs.add(slug);
      pending.push({
        imageUrl: p.imageUrl || '',
        params: [
          categoryId, brandId ?? null, p.name, slug, p.sku, p.mpn || null, p.brandName || '',
          p.condition || 'NEW', p.priceNgn, p.priceUsdSource,
          p.source === 'converted' ? USD_NGN_RATE : null, p.source,
          p.source === 'converted' ? new Date() : null, 'NGN', p.stock, p.active, p.imageUrl || null,
        ],
      });
    }
    const CHUNK = 200;
    for (let i = 0; i < pending.length; i += CHUNK) {
      const chunk = pending.slice(i, i + CHUNK);
      const values: string[] = [];
      const params: unknown[] = [];
      chunk.forEach((item, rowIdx) => {
        const base = rowIdx * item.params.length;
        values.push(`(gen_random_uuid(), ${item.params.map((_, colIdx) => `$${base + colIdx + 1}`).join(', ')}, 'ACTIVE', now(), now())`);
        params.push(...item.params);
      });
      await client.query(
        `INSERT INTO "Product"
           ("id", "categoryId", "brandId", "name", "slug", "sku", "manufacturerPartNumber", "brand",
            "condition", "price", "priceUsdSource", "fxRateUsed", "priceSource", "priceUpdatedAt",
            "sourceCurrency", "stock", "isActive", "imageUrl", "lifecycleStatus", "createdAt", "updatedAt")
         VALUES ${values.join(', ')}`,
        params,
      );
      // Images only exist on the curated manual products (few rows).
      for (const item of chunk) {
        if (!item.imageUrl) continue;
        await client.query(
          `INSERT INTO "ProductMedia" ("id", "productId", "url", "isPrimary", "sortOrder", "createdAt")
           SELECT gen_random_uuid(), p."id", $1, TRUE, 0, now()
           FROM "Product" p WHERE p."sku" = $2`,
          [item.imageUrl, item.params[4]],
        );
      }
      imported += chunk.length;
    }
    await client.query('COMMIT');
    report.push(`Imported ${imported} products in one transaction`);
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Import failed, transaction rolled back:', e);
    process.exit(1);
  }

  // Final report.
  const countRows = await client.query(`
    SELECT 'Category' t, count(*)::int c FROM "Category"
    UNION ALL SELECT 'Brand', count(*)::int FROM "Brand"
    UNION ALL SELECT 'Product', count(*)::int FROM "Product"
    UNION ALL SELECT 'ProductMedia', count(*)::int FROM "ProductMedia"
    UNION ALL SELECT 'Product (manual)', count(*)::int FROM "Product" WHERE "priceSource" = 'manual'
    UNION ALL SELECT 'Product (converted)', count(*)::int FROM "Product" WHERE "priceSource" = 'converted'
    UNION ALL SELECT 'Product (active)', count(*)::int FROM "Product" WHERE "isActive"
    UNION ALL SELECT 'Product (inactive)', count(*)::int FROM "Product" WHERE NOT "isActive"`);
  console.log('\nTable counts:');
  countRows.rows.forEach((r) => console.log(`  ${r.t}: ${r.c}`));
  report.forEach((r) => console.log('  ' + r));

  // Spot checks: three products with brand and category names.
  const spots = await client.query(`
    SELECT p."sku", p."name", b."name" AS brand, c."name" AS category, p."price"
    FROM "Product" p LEFT JOIN "Brand" b ON b."id" = p."brandId" LEFT JOIN "Category" c ON c."id" = p."categoryId"
    WHERE p."sku" IN ('CSC-CBS110-16T', 'MTK-HAPAX3', 'UBI-U6-PRO')`);
  console.log('\nSpot checks:');
  spots.rows.forEach((r) => console.log(`  ${r.sku} | ${r.name} | brand: ${r.brand ?? '-'} | category: ${r.category ?? '-'} | ₦${Number(r.price).toLocaleString('en-NG')}`));

  const converted = await client.query(`
    SELECT "name", "priceUsdSource", "fxRateUsed", "price" FROM "Product"
    WHERE "priceSource" = 'converted' ORDER BY "createdAt" LIMIT 20`);
  if (converted.rows.length) {
    console.log('\nFirst 20 converted prices (name | US$ | rate | formula result):');
    converted.rows.forEach((r) =>
      console.log(`  ${r.name} | US$${Number(r.priceUsdSource).toFixed(2)} | ${Number(r.fxRateUsed)} | ₦${Number(r.price).toLocaleString('en-NG')}`));
  }

  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
