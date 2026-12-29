// Shared product comparison list. Signed-in users get a server-backed list
// (CompareItem table via /api/completion/compare) that follows them across
// devices; guests fall back to localStorage. Changes broadcast an event so
// the floating tray and row buttons stay in sync.
import { api, hasSession } from "./api";

export const COMPARE_EVENT = "digimart:compare-changed";
export const CART_EVENT = "digimart:cart-changed";
export const COMPARE_LIMIT = 4;

const GUEST_KEY = "digimart.compare";

let cached: string[] | null = null;
let loading: Promise<string[]> | null = null;
let cacheVersion = 0;

const emit = () => window.dispatchEvent(new Event(COMPARE_EVENT));

const readGuest = (): string[] => {
  try {
    const raw = window.localStorage.getItem(GUEST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
};

const writeGuest = (ids: string[]) => {
  window.localStorage.setItem(GUEST_KEY, JSON.stringify(ids.slice(0, COMPARE_LIMIT)));
};

export const getCompareIds = async (force = false): Promise<string[]> => {
  if (typeof window === "undefined") return [];
  if (cached && !force) return cached;
  if (hasSession()) {
    if (loading) return loading;
    const version = cacheVersion;
    loading = (async () => {
      let next: string[];
      try {
        const body = await api("/api/completion/compare");
        next = (body?.data ?? []).map((item: any) => item.productId);
      } catch {
        next = cached ?? [];
      }
      if (version === cacheVersion) {
        cached = next;
        loading = null;
      }
      return next;
    })();
    return loading;
  }
  cached = readGuest();
  return cached;
};

export const invalidateCompare = () => {
  cacheVersion += 1;
  cached = null;
  loading = null;
  emit();
};

export const isCompared = (productId: string) => cached?.includes(productId) ?? false;

// Resolves to the new list, or null when the product was already present.
export const addCompare = async (productId: string): Promise<string[] | null> => {
  let next: string[];
  if (hasSession()) {
    try {
      await api("/api/completion/compare", { method: "POST", body: { productId } });
    } catch {
      return null;
    }
    cacheVersion += 1;
    cached = null;
    loading = null;
    next = await getCompareIds(true);
  } else {
    const ids = readGuest();
    if (ids.includes(productId)) return null;
    // Keep the newest four: the oldest entry drops off when the list is full.
    next = [...ids, productId].slice(-COMPARE_LIMIT);
    writeGuest(next);
    cached = next;
  }
  emit();
  return next;
};

export const removeCompare = async (productId: string) => {
  if (hasSession()) {
    try {
      await api(`/api/completion/compare/${productId}`, { method: "DELETE" });
    } catch {
      return;
    }
    cacheVersion += 1;
    cached = null;
    loading = null;
    cached = await getCompareIds(true);
  } else {
    cached = readGuest().filter((id) => id !== productId);
    writeGuest(cached);
  }
  emit();
};

export const clearCompare = async () => {
  if (hasSession()) {
    try {
      await api("/api/completion/compare", { method: "DELETE" });
    } catch {
      return;
    }
    cacheVersion += 1;
    loading = null;
    cached = [];
  } else {
    window.localStorage.removeItem(GUEST_KEY);
    cached = [];
  }
  emit();
};
