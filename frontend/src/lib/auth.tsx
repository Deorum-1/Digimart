import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, clearTokens, getRefreshToken, getToken, setTokens } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken() && !getRefreshToken()) {
      setReady(true);
      return;
    }
    api("/api/auth/me")
      .then((body) => setUser(body?.data ?? null))
      .catch(() => clearTokens())
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (email, password) => {
    const body = await api("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setTokens(body.data.token, body.data.refreshToken);
    const profile = await api("/api/auth/me").catch(() => null);
    setUser(profile?.data ?? null);
    return body.data;
  }, []);

  const register = useCallback(async (payload) => {
    const body = await api("/api/auth/register", {
      method: "POST",
      body: payload,
    });
    return body.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      /* session may already be gone */
    }
    clearTokens();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, register, logout, setUser }),
    [user, ready, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
