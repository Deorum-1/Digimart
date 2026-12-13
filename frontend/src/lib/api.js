// Single source for the backend address. VITE_API_URL wins when set; in dev
// builds it falls back to the local backend, in production builds to the
// same origin (the host routes /api to the backend). Trailing slashes are
// stripped so paths like `${API_URL}/api/...` never double up.
const DEV_FALLBACK = import.meta.env.DEV ? "http://localhost:5000" : "";
export const API_URL = (import.meta.env.VITE_API_URL ?? DEV_FALLBACK).replace(/\/+$/, "");

const TOKEN_KEY = "digimart.token";
const REFRESH_KEY = "digimart.refreshToken";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);

export const setTokens = (token, refreshToken) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
};

export const clearTokens = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let refreshing = null;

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

export const api = async (path, { method = "GET", body, retry = true } = {}) => {
  const headers = {};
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

  let payload = null;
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

export const formatNaira = (value) =>
  `₦${Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
