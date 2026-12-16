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
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : undefined;
};

const rate = flag('--rate') ?? Number(process.env.USD_NGN_RATE ?? 1365);
const markup = flag('--markup') ?? Number(process.env.MARKUP_PERCENT ?? 0);
const vat = flag('--vat') ?? Number(process.env.VAT_PERCENT ?? 0);
const DRY_RUN = args.includes('--dry-run');

if (!Number.isFinite(rate) || rate <= 0) {
  console.error('Invalid rate. Use --rate <n> or set USD_NGN_RATE.');
  process.exit(1);
}

const roundTo500 = (n: number) => Math.round(n / 500) * 500;

async function main() {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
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
