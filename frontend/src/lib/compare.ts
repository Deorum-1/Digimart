// Shared product comparison list. Signed-in users get a server-backed list
// (CompareItem table via /api/completion/compare) that follows them across
// devices; guests fall back to localStorage. Changes broadcast an event so
// the floating tray and row buttons stay in sync.
import { api, getToken } from "./api";

export const COMPARE_EVENT = "digimart:compare-changed";
export const CART_EVENT = "digimart:cart-changed";
export const COMPARE_LIMIT = 4;

const GUEST_KEY = "digimart.compare";

let cached: string[] | null = null;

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
  if (getToken()) {
    try {
      const body = await api("/api/completion/compare");
      cached = (body?.data ?? []).map((item: any) => item.productId);
    } catch {
      cached = cached ?? [];
    }
    return cached;
  }
  cached = readGuest();
  return cached;
};

export const isCompared = (productId: string) => cached?.includes(productId) ?? false;

// Resolves to the new list, or null when the product was already present.
export const addCompare = async (productId: string): Promise<string[] | null> => {
  let next: string[];
  if (getToken()) {
    try {
      await api("/api/completion/compare", { method: "POST", body: { productId } });
    } catch {
      return null;
    }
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
  if (getToken()) {
    try {
      await api(`/api/completion/compare/${productId}`, { method: "DELETE" });
    } catch {
      return;
    }
    cached = await getCompareIds(true);
  } else {
    cached = readGuest().filter((id) => id !== productId);
    writeGuest(cached);
  }
  emit();
};

export const clearCompare = async () => {
  if (getToken()) {
    try {
      await api("/api/completion/compare", { method: "DELETE" });
    } catch {
      return;
    }
    cached = [];
  } else {
    window.localStorage.removeItem(GUEST_KEY);
    cached = [];
  }
  emit();
};
