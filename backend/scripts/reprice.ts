/**
 * Recalculate all 'converted' product prices from priceUsdSource with a new rate.
 * Never touches products with price_source = 'manual'.
 *
 * Usage:
 *   npm run reprice [-- --rate 1380] [-- --markup 5] [-- --vat 7.5]
 *
 * Defaults come from the environment: USD_NGN_RATE (1365), MARKUP_PERCENT (0), VAT_PERCENT (0).
 * Rounding: nearest 500 Naira.
 */
import 'dotenv/config';
import pg from 'pg';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
// Numeric CLI options are validated explicitly: a value like "abc" must fail
// rather than produce NaN prices.
const parseOption = (name: string, envName: string, fallback: number, allowZero: boolean): number => {
  const i = args.indexOf(name);
  const raw = i >= 0 ? args[i + 1] : process.env[envName];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0)) {
    console.error(`Invalid ${name} "${raw}". Use a finite ${allowZero ? 'non-negative' : 'positive'} number.`);
    process.exit(1);
  }
  return value;
};

const rate = parseOption('--rate', 'USD_NGN_RATE', 1365, false);
// MARKUP_PERCENT and VAT_PERCENT may legitimately be zero; negative values
// would produce negative prices and are rejected.
const markup = parseOption('--markup', 'MARKUP_PERCENT', 0, true);
const vat = parseOption('--vat', 'VAT_PERCENT', 0, true);

const roundTo500 = (n: number) => Math.round(n / 500) * 500;

// TLS policy: local connections stay plain (matching the documented
// DATABASE_URL); remote connections verify the server certificate. A private
// CA can be supplied via PG_SSL_CA (PEM contents).
function pgClientConfig(url: string | undefined): pg.ClientConfig {
  let hostname = '';
  try { hostname = url ? new URL(url).hostname : ''; } catch { /* keep empty */ }
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(hostname);
  const config: pg.ClientConfig = { connectionString: url };
  if (!isLocal) {
    const ca = process.env.PG_SSL_CA;
    config.ssl = ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  }
  return config;
}

async function main() {
  const client = new pg.Client(pgClientConfig(process.env.DATABASE_URL));
  await client.connect();
  const targets = await client.query(
    `SELECT "id", "name", "priceUsdSource", "price" FROM "Product"
     WHERE "priceSource" = 'converted' AND "priceUsdSource" IS NOT NULL`,
  );
  console.log(`Recalculating ${targets.rows.length} converted products at rate ${rate}, markup ${markup}%, VAT ${vat}%${DRY_RUN ? ' (dry run)' : ''}`);
  if (!DRY_RUN) await client.query('BEGIN');
  let changed = 0;
  for (const row of targets.rows) {
    const newPrice = roundTo500(Number(row.priceUsdSource) * rate * (1 + markup / 100) * (1 + vat / 100));
    // Never write a non-finite or non-positive price: the product API enforces
    // the same rule, and a bad combination of flags must not bypass it.
    if (!Number.isFinite(newPrice) || newPrice <= 0) {
      console.error(`Refusing to write invalid price for ${row.name} (SKU: ${row.id}): ${newPrice}. Check --rate/--markup/--vat.`);
      if (!DRY_RUN) await client.query('ROLLBACK');
      await client.end();
      process.exit(1);
    }
    if (Number(row.price) === newPrice) continue;
    changed++;
    console.log(`  ${row.name}: ${Number(row.priceUsdSource).toFixed(2)} USD -> N${newPrice.toLocaleString('en-NG')} (was ${Number(row.price).toLocaleString('en-NG')})`);
    if (!DRY_RUN) {
      await client.query(
        `UPDATE "Product" SET "price" = $1, "fxRateUsed" = $2, "priceUpdatedAt" = now() WHERE "id" = $3`,
        [newPrice, rate, row.id],
      );
    }
  }
  if (!DRY_RUN) await client.query('COMMIT');
  console.log(`${changed} price(s) updated, ${targets.rows.length - changed} already correct. Manual prices untouched.`);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
