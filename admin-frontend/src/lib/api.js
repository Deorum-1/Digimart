export const API_URL = "";

const TOKEN_KEY = "digimart.token";
const REFRESH_KEY = "digimart.refreshToken";
const CSRF_COOKIE = "digimart_csrf";
let sessionActive = false;
let refreshing = null;

export const hasSession = () => sessionActive;

export const setSessionAuthenticated = (authenticated) => {
  sessionActive = authenticated;
};

export const clearTokens = () => {
  sessionActive = false;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
};

if (typeof window !== "undefined") clearTokens();

const readCsrfToken = () => {
  const prefix = `${CSRF_COOKIE}=`;
  const cookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
};

const requestHeaders = (method, hasBody) => {
  const headers = { "x-auth-mode": "cookie" };
  if (hasBody) headers["content-type"] = "application/json";
  if (!["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
    const csrfToken = readCsrfToken();
    if (csrfToken) headers["x-csrf-token"] = csrfToken;
  }
  return headers;
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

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

export const api = async (path, { method = "GET", body, retry = true } = {}) => {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: requestHeaders(method, body !== undefined),
    credentials: "include",
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (
    response.status === 401 &&
    retry &&
    path !== "/api/auth/login" &&
    path !== "/api/auth/refresh"
  ) {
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

export const uploadImage = async (file, retry = true) => {
  const form = new FormData();
  form.append("file", file);

  const response = await fetch(`${API_URL}/api/uploads`, {
    method: "POST",
    headers: requestHeaders("POST", false),
    credentials: "include",
    body: form,
  });

  if (response.status === 401 && retry) {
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
