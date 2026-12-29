import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

const latencyWindowMs = 60_000;
const maxLatencySamples = 5_000;
const latencySamples: { timestamp: number; durationMs: number }[] = [];

const latencySummaryTimer = setInterval(() => {
  const cutoff = Date.now() - latencyWindowMs;
  while (latencySamples.length > 0 && latencySamples[0].timestamp < cutoff) {
    latencySamples.shift();
  }
  if (latencySamples.length === 0) return;

  const sorted = latencySamples
    .map((sample) => sample.durationMs)
    .sort((left, right) => left - right);
  const p95Index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  console.log(JSON.stringify({
    level: "info",
    event: "api_latency_percentile",
    windowMs: latencyWindowMs,
    sampleCount: sorted.length,
    sampleCap: maxLatencySamples,
    p95DurationMs: Math.round(sorted[p95Index] * 100) / 100,
  }));
}, latencyWindowMs);
latencySummaryTimer.unref();

export interface RequestWithId extends Request {
  requestId?: string;
}

export const requestContext = (
  req: RequestWithId,
  res: Response,
  next: NextFunction,
) => {
  const requestId = req.header("x-request-id")?.trim() || randomUUID();
  req.requestId = requestId;
  res.setHeader("x-request-id", requestId);

  const path = req.originalUrl.split("?")[0];
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const timestamp = Date.now();
    if (path === "/api" || path.startsWith("/api/")) {
      latencySamples.push({ timestamp, durationMs });
      while (
        latencySamples.length > maxLatencySamples ||
        latencySamples[0]?.timestamp < timestamp - latencyWindowMs
      ) {
        latencySamples.shift();
      }
    }
    console.log(
      JSON.stringify({
        level: "info",
        requestId,
        method: req.method,
        path,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
      }),
    );
  });

  next();
};
