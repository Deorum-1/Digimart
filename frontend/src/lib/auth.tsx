import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, clearTokens, setSessionAuthenticated } from "./api";
import { invalidateCompare } from "./compare";
import { invalidateWishlist } from "./wishlist";

const AuthContext = createContext(null);

const invalidateUserCaches = () => {
  invalidateCompare();
  invalidateWishlist();
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api("/api/auth/me")
      .then((body) => {
        setSessionAuthenticated(true);
        invalidateUserCaches();
        setUser(body?.data ?? null);
      })
      .catch(() => {
        clearTokens();
        invalidateUserCaches();
        setUser(null);
      })
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (email, password) => {
    const body = await api("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setSessionAuthenticated(true);
    invalidateUserCaches();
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
    invalidateUserCaches();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, register, logout, setUser }),
    [user, ready, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
