// Single source for the backend address. NEXT_PUBLIC_API_URL wins when set; in
// dev builds it falls back to the local backend, in production builds to the
// app's own basePath so same-origin calls hit the /admin/api rewrite (which
// Next.js serves in both `next dev` and `next start`). Trailing slashes are
// stripped so paths like `${API_URL}/api/...` never double up.
const DEV_FALLBACK = process.env.NODE_ENV !== "production" ? "http://localhost:5000" : "";
const PROD_FALLBACK = process.env.NEXT_PUBLIC_BASE_PATH ?? "/admin";
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  DEV_FALLBACK ||
  PROD_FALLBACK
).replace(/\/+$/, "");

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

// Uploads an image file to POST /api/uploads (multipart) and returns the
// hosted URL to store in an imageUrl field. Follows the same refresh-on-401
// behaviour as api().
export const uploadImage = async (file, retry = true) => {
  const form = new FormData();
  form.append("file", file);
  const headers = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;

  const response = await fetch(`${API_URL}/api/uploads`, {
    method: "POST",
    headers,
    body: form,
  });

  if (response.status === 401 && retry && getRefreshToken()) {
    try {
      await refreshSession();
      return uploadImage(file, false);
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
    throw new ApiError(response.status, payload?.message ?? "Image upload failed");
  }
  return payload?.data?.url ?? null;
};

export const formatNaira = (value) =>
  `₦${Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
