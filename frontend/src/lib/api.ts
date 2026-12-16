// Backend address from NEXT_PUBLIC_API_URL (e.g. "https://digimart-api.onrender.com").
// Calls look like fetch(`${API}/api/products`) — the /api prefix is part of
// the backend's mounted routes, so NEXT_PUBLIC_API_URL should not include it.
// Unset in development, calls go through the Next.js rewrite to the local backend.
const API = process.env.NEXT_PUBLIC_API_URL ?? "";
export const API_URL = API.replace(/\/+$/, "");

const TOKEN_KEY = "digimart.token";
const REFRESH_KEY = "digimart.refreshToken";

// Guarded so pages can be prerendered on the server, where localStorage
// does not exist — reads return null and writes are skipped.
export const getToken = () =>
  typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY);
export const getRefreshToken = () =>
  typeof window === "undefined" ? null : window.localStorage.getItem(REFRESH_KEY);

export const setTokens = (token: string, refreshToken: string) => {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  if (refreshToken) window.localStorage.setItem(REFRESH_KEY, refreshToken);
};

export const clearTokens = () => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let refreshing: Promise<string> | null = null;

const refreshSession = async () => {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = getRefreshToken();
      if (!refreshToken) throw new ApiError(401, "Not authenticated");
      const response = await fetch(`${API_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) throw new ApiError(401, "Session expired");
      const body = await response.json();
      setTokens(body.data.token, body.data.refreshToken);
      return body.data.token;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
};

export const api = async (path: string, { method = "GET", body, retry = true }: { method?: string; body?: unknown; retry?: boolean } = {}) => {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (response.status === 401 && retry && getRefreshToken()) {
    try {
      await refreshSession();
      return api(path, { method, body, retry: false });
    } catch {
      clearTokens();
    }
  }

  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new ApiError(response.status, payload?.message ?? "Request failed");
  }
  return payload;
};

export const formatNaira = (value: unknown) =>
  `₦${Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

// Server-side fetch for getServerSideProps: calls the backend directly using
// the same address the rewrites proxy to (BACKEND_URL), so the first HTML
// response already contains the page data. Returns null when unreachable —
// pages then fall back to their client-side fetch.
export const serverGet = async (path: string): Promise<any | null> => {
  const base = (process.env.BACKEND_URL ?? "http://localhost:5000").replace(/\/+$/, "");
  // A stalled backend must not hang SSR: bound the whole call (including
  // reading the body) and fall back to the client fetch when the deadline hits.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(`${base}${path}`, {
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
};
