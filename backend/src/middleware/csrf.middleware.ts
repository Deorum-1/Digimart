import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { environment } from "../config/environment.js";
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "../utils/auth-cookies.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

const matchesToken = (cookieToken: string | undefined, headerToken: string) => {
  if (!cookieToken) return false;
  const cookieBytes = Buffer.from(cookieToken);
  const headerBytes = Buffer.from(headerToken);
  if (cookieBytes.length !== headerBytes.length) return false;
  return timingSafeEqual(cookieBytes, headerBytes);
};

export const csrfProtection = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (safeMethods.has(req.method)) {
    next();
    return;
  }

  const hasSessionCookie = Boolean(
    req.cookies?.[ACCESS_TOKEN_COOKIE] ||
      req.cookies?.[REFRESH_TOKEN_COOKIE],
  );
  if (!hasSessionCookie) {
    next();
    return;
  }

  const origin = req.get("origin");
  const csrfCookie = req.cookies?.[CSRF_TOKEN_COOKIE] as string | undefined;
  const csrfHeader = req.get("x-csrf-token") ?? "";
  if (
    !origin ||
    !environment.corsOrigins.includes(origin) ||
    !matchesToken(csrfCookie, csrfHeader)
  ) {
    res.status(403).json({
      success: false,
      code: "CSRF_VALIDATION_FAILED",
      message: "Request origin or CSRF token is invalid",
    });
    return;
  }

  next();
};
