// Browser requests stay on the frontend origin and pass through its /api rewrite.
export const API_URL = "";

const TOKEN_KEY = "digimart.token";
const REFRESH_KEY = "digimart.refreshToken";
const CSRF_COOKIE = "digimart_csrf";
let sessionActive = false;

export const hasSession = () => sessionActive;

export const setSessionAuthenticated = (authenticated: boolean) => {
  sessionActive = authenticated;
};

export const setPublicPageCache = (response: {
  setHeader: (name: string, value: string) => void;
}) => {
  response.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
};

export const clearTokens = () => {
  sessionActive = false;
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
};

if (typeof window !== "undefined") clearTokens();

const readCsrfToken = () => {
  if (typeof document === "undefined") return "";
  const prefix = `${CSRF_COOKIE}=`;
  const cookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
};

const requestHeaders = (method: string, hasBody: boolean) => {
  const headers: Record<string, string> = { "x-auth-mode": "cookie" };
  if (hasBody) headers["content-type"] = "application/json";
  if (!["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
    const csrfToken = readCsrfToken();
    if (csrfToken) headers["x-csrf-token"] = csrfToken;
  }
  return headers;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let refreshing: Promise<void> | null = null;

const refreshSession = async () => {
  if (!refreshing) {
    refreshing = (async () => {
      const response = await fetch(`${API_URL}/api/auth/refresh`, {
        method: "POST",
        headers: requestHeaders("POST", false),
        credentials: "include",
      });
      if (!response.ok) throw new ApiError(401, "Session expired");
      setSessionAuthenticated(true);
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
};

export const api = async (path: string, { method = "GET", body, retry = true, signal }: { method?: string; body?: unknown; retry?: boolean; signal?: AbortSignal } = {}) => {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: requestHeaders(method, body !== undefined),
    credentials: "include",
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    ...(signal ? { signal } : {}),
  });

  if (
    response.status === 401 &&
    retry &&
    path !== "/api/auth/login" &&
    path !== "/api/auth/refresh"
  ) {
    try {
      await refreshSession();
      return api(path, { method, body, retry: false, signal });
    } catch (error) {
      if (signal?.aborted) throw error;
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
  const base = (
    process.env.BACKEND_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://127.0.0.1:5000"
  ).replace(/\/+$/, "");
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
