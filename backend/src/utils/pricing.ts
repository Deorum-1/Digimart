import { databasePool } from "../prisma/pg.js";

const round2 = (value: number) => Math.round(value * 100) / 100;

// Latest active USD to NGN exchange rate, or null when none has been set.
export async function getLatestUsdNgnRate(): Promise<number | null> {
  const result = await databasePool.query(
    `SELECT rate FROM "ExchangeRate"
     WHERE "sourceCurrency" = 'USD'
       AND "targetCurrency" = 'NGN'
       AND "isActive" = true
     ORDER BY "effectiveAt" DESC
     LIMIT 1`,
  );
  const value = Number(result.rows[0]?.rate);
  return Number.isFinite(value) && value > 0 ? value : null;
}

type PriceSource = {
  price: unknown;
  salePrice?: unknown;
  sourcePrice?: unknown;
  sourceCurrency?: string | null;
};

// Effective NGN unit price for a product. Products sourced in USD are
// converted with the current rate so rate changes apply automatically;
// a stored NGN salePrice always wins over the converted base.
export function effectiveNgnPrice(
  product: PriceSource,
  usdRate: number | null,
): number {
  if (product.salePrice !== undefined && product.salePrice !== null) {
    const sale = Number(product.salePrice);
    if (Number.isFinite(sale) && sale > 0) return round2(sale);
  }

  if (
    product.sourceCurrency === "USD" &&
    product.sourcePrice !== undefined &&
    product.sourcePrice !== null &&
    usdRate !== null
  ) {
    const converted = Number(product.sourcePrice) * usdRate;
    if (Number.isFinite(converted) && converted > 0) return round2(converted);
  }

  const stored = Number(product.price);
  return Number.isFinite(stored) && stored > 0 ? round2(stored) : 0;
}
