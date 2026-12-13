import { db } from "../prisma/db.js";

// Free, key-less exchange rate API. Responds with:
// { result: "success", rates: { NGN: 1234.56, ... }, time_last_update_utc: ... }
const DEFAULT_RATE_API_URL = "https://open.er-api.com/v6/latest/USD";
const REFRESH_INTERVAL_MS = 60 * 60 * 1000; // refresh hourly
const STARTUP_DELAY_MS = 5 * 1000;

interface RateApiResponse {
  result?: string;
  rates?: Record<string, number>;
}

let timer: NodeJS.Timeout | null = null;

async function fetchLiveUsdNgnRate(): Promise<number | null> {
  const url = process.env.EXCHANGE_RATE_API_URL?.trim() || DEFAULT_RATE_API_URL;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error(
        `Exchange rate API responded with status ${response.status}`,
      );
      return null;
    }
    const payload = (await response.json()) as RateApiResponse;
    const ngn = Number(payload?.rates?.NGN);
    if (payload?.result !== "success" || !Number.isFinite(ngn) || ngn <= 0) {
      console.error("Exchange rate API returned no usable NGN rate");
      return null;
    }
    return ngn;
  } catch (error) {
    console.error("Failed to fetch live USD/NGN exchange rate:", error);
    return null;
  }
}

async function currentActiveRate(): Promise<number | null> {
  const rates = await db.orm.public.ExchangeRate
    .where({
      sourceCurrency: "USD",
      targetCurrency: "NGN",
      isActive: true,
    })
    .all();
  if (rates.length === 0) return null;
  const latest = rates.reduce((current, rate) =>
    new Date(rate.effectiveAt).getTime() >
    new Date(current.effectiveAt).getTime()
      ? rate
      : current,
  );
  const value = Number(latest.rate);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// Fetches the live market rate and stores it as the active USD->NGN rate
// when it differs from what is currently in the database.
export async function refreshUsdNgnRate(): Promise<number | null> {
  const liveRate = await fetchLiveUsdNgnRate();
  if (liveRate === null) return null;

  const storedRate = await currentActiveRate();
  // Skip the write while the stored value is still accurate to the naira.
  if (storedRate !== null && Math.abs(storedRate - liveRate) < 0.01) {
    return storedRate;
  }

  const existing = await db.orm.public.ExchangeRate
    .where({ sourceCurrency: "USD", targetCurrency: "NGN" })
    .all();
  for (const rate of existing) {
    if (rate.isActive) {
      await db.orm.public.ExchangeRate
        .where({ id: rate.id })
        .update({ isActive: false });
    }
  }

  const created = await db.orm.public.ExchangeRate.create({
    sourceCurrency: "USD",
    targetCurrency: "NGN",
    rate: liveRate.toFixed(6),
    effectiveAt: new Date(),
    isActive: true,
  });
  console.log(
    `USD/NGN exchange rate updated to ${created.rate} (was ${storedRate ?? "none"})`,
  );
  return liveRate;
}

// Runs one refresh at startup and then on an hourly interval. Failures are
// logged and leave the previously stored rate in place.
export function startExchangeRateScheduler(): void {
  if (timer) return;
  const run = () => {
    refreshUsdNgnRate().catch((error) => {
      console.error("Exchange rate refresh failed:", error);
    });
  };
  setTimeout(run, STARTUP_DELAY_MS);
  timer = setInterval(run, REFRESH_INTERVAL_MS);
  timer.unref();
}
