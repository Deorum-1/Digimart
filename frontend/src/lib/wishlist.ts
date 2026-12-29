// Shared wishlist state. Loads the signed-in user's wishlist product ids once
// per session and keeps them cached so every product row can render and
// toggle its heart without extra requests. Changes broadcast an event.
import { api, hasSession } from "./api";

export const WISHLIST_EVENT = "digimart:wishlist-changed";

let cached: Set<string> | null = null;
let loading: Promise<Set<string>> | null = null;
let cacheVersion = 0;

const emit = () => window.dispatchEvent(new Event(WISHLIST_EVENT));

export const loadWishlist = async (force = false): Promise<Set<string>> => {
  if (typeof window === "undefined") return new Set();
  if (cached && !force) return cached;
  if (!loading) {
    const version = cacheVersion;
    loading = (async () => {
      let next: Set<string>;
      if (!hasSession()) {
        next = new Set();
      } else {
        try {
          const body = await api("/api/completion/wishlist");
          next = new Set((body?.data ?? []).map((item: any) => item.productId));
        } catch {
          next = cached ?? new Set();
        }
      }
      if (version === cacheVersion) {
        cached = next;
        loading = null;
        emit();
      }
      return next;
    })();
  }
  return loading;
};

export const isWishlisted = (productId: string) => cached?.has(productId) ?? false;

export type WishlistToggle = "added" | "removed" | "auth";

export const toggleWishlist = async (productId: string): Promise<WishlistToggle> => {
  if (!hasSession()) return "auth";
  const has = cached?.has(productId) ?? false;
  try {
    if (has) {
      await api(`/api/completion/wishlist/${productId}`, { method: "DELETE" });
      cached?.delete(productId);
    } else {
      await api("/api/completion/wishlist", { method: "POST", body: { productId } });
      cached?.add(productId);
    }
  } catch {
    return has ? "added" : "removed";
  }
  emit();
  return has ? "removed" : "added";
};

// Call after removing a wishlist item through another surface (e.g. the
// account wishlist page) so the cache refetches on next read.
export const invalidateWishlist = () => {
  cacheVersion += 1;
  cached = null;
  loading = null;
  emit();
};
