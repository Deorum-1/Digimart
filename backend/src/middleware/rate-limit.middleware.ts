import type { NextFunction, Request, Response } from "express";

type RateLimitEntry = {
  count: number;
  expiresAt: number;
};

const memoryBuckets = new Map<string, RateLimitEntry>();

const incrementMemoryBucket = (key: string, windowMs: number) => {
  const now = Date.now();
  let entry = memoryBuckets.get(key);
  if (!entry || entry.expiresAt <= now) {
    if (memoryBuckets.size >= 1000) {
      for (const [bucketKey, bucket] of memoryBuckets) {
        if (bucket.expiresAt <= now) memoryBuckets.delete(bucketKey);
      }
      if (memoryBuckets.size >= 1000) {
        const oldestKey = memoryBuckets.keys().next().value;
        if (oldestKey !== undefined) memoryBuckets.delete(oldestKey);
      }
    }
    entry = { count: 0, expiresAt: now + windowMs };
    memoryBuckets.set(key, entry);
  }
  entry.count += 1;
  return { count: entry.count, ttl: Math.max(0, entry.expiresAt - now) };
};

export const createRateLimit = (
  windowMs: number,
  maxRequests: number,
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const route = `${req.baseUrl}${req.path}`.replace(/\/+$/, "") || "/";
    const key = `digimart:rate-limit:${req.ip}:${req.method}:${route}`;
    const { count, ttl } = incrementMemoryBucket(key, windowMs);
    if (count > maxRequests) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil(ttl / 1000))));
      res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again later.",
      });
      return;
    }

    next();
  };
};
