import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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
  const authAttempt = useRef(0);

  useEffect(() => {
    const attempt = authAttempt.current;
    api("/api/auth/me")
      .then((body) => {
        if (attempt !== authAttempt.current) return;
        setSessionAuthenticated(true);
        invalidateUserCaches();
        setUser(body?.data ?? null);
      })
      .catch(() => {
        if (attempt !== authAttempt.current) return;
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
    authAttempt.current += 1;
    setSessionAuthenticated(true);
    invalidateUserCaches();
    setUser(body?.data?.user ?? null);
    return body.data;
  }, []);

  const loginWithGoogle = useCallback(async (credential) => {
    const body = await api("/api/auth/google", {
      method: "POST",
      body: { credential },
    });
    authAttempt.current += 1;
    setSessionAuthenticated(true);
    invalidateUserCaches();
    setUser(body?.data?.user ?? null);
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
    authAttempt.current += 1;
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
    () => ({ user, ready, login, loginWithGoogle, register, logout, setUser }),
    [user, ready, login, loginWithGoogle, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
