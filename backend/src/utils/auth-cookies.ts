import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { environment } from "../config/environment.js";

export const ACCESS_TOKEN_COOKIE = "digimart_access";
export const REFRESH_TOKEN_COOKIE = "digimart_refresh";
export const CSRF_TOKEN_COOKIE = "digimart_csrf";
const AUTH_COOKIE_MODE_HEADER = "x-auth-mode";

const secure = environment.nodeEnv === "production";
const sameSite = "lax" as const;

export const isCookieAuthRequest = (req: Request) =>
  req.get(AUTH_COOKIE_MODE_HEADER) === "cookie";

export const setAuthCookies = (
  res: Response,
  accessToken: string,
  refreshToken: string,
) => {
  res.setHeader("Cache-Control", "no-store");
  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
    maxAge: 60 * 60 * 1000,
  });
  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: "/api/auth",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.cookie(CSRF_TOKEN_COOKIE, randomBytes(32).toString("hex"), {
    secure,
    sameSite,
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
};

export const clearAuthCookies = (res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.clearCookie(ACCESS_TOKEN_COOKIE, { secure, sameSite, path: "/" });
  res.clearCookie(REFRESH_TOKEN_COOKIE, {
    secure,
    sameSite,
    path: "/api/auth",
  });
  res.clearCookie(CSRF_TOKEN_COOKIE, { secure, sameSite, path: "/" });
};

export const getCookieAccessToken = (req: Request) =>
  req.cookies?.[ACCESS_TOKEN_COOKIE] as string | undefined;

export const getCookieRefreshToken = (req: Request) =>
  req.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
