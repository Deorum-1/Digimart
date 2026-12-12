import type { NextFunction, Request, Response } from "express";

type RateLimitEntry = {
  count: number;
  expiresAt: number;
};

const buckets = new Map<string, RateLimitEntry>();

export const createInMemoryRateLimit = (
  windowMs: number,
  maxRequests: number,
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.originalUrl}`;
    const now = Date.now();
    const current = buckets.get(key);

    if (!current || current.expiresAt <= now) {
      buckets.set(key, { count: 1, expiresAt: now + windowMs });
      next();
      return;
    }

    if (current.count >= maxRequests) {
      res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again later.",
      });
      return;
    }

    current.count += 1;
    next();
  };
};
