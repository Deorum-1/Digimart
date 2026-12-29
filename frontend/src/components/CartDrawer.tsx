import { useEffect, useState } from "react";
import Link from "next/link";
import { api, formatNaira, hasSession } from "../lib/api";
import { useAuth } from "../lib/auth";

export default function CartDrawer({ open, onClose, onCountChange }: any) {
  const { user, ready } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Starts false so the first client render matches the server; synced after
  // hydration and when the cookie-backed session is checked.
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSignedIn(ready && hasSession());
  }, [ready, user]);

  const loadCart = () => {
    if (!hasSession()) {
      setItems([]);
      onCountChange?.(0);
      return;
    }
    setLoading(true);
    setError("");
    api("/api/cart")
      .then((body: any) => {
        const list = body?.data?.items ?? [];
        setItems(list);
        onCountChange?.(list.reduce((sum: number, item: any) => sum + item.quantity, 0));
      })
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open && ready) loadCart();
  }, [open, ready, user]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const setQuantity = async (itemId: unknown, quantity: number) => {
    setError("");
    try {
      await api(`/api/cart/${itemId}`, { method: "PUT", body: { quantity } });
      loadCart();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const removeItem = async (itemId: unknown) => {
    setError("");
    try {
      await api(`/api/cart/${itemId}`, { method: "DELETE" });
      loadCart();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);

  return (
    <>
      {open && <div className="drawer-backdrop" onClick={onClose} />}
      <aside className={open ? "cart-drawer open" : "cart-drawer"} aria-hidden={!open} aria-label="Shopping cart">
        <header className="drawer-head">
          <h2>Your cart</h2>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close cart">&times;</button>
        </header>

        {loading ? (
          <p className="muted drawer-pad">Loading your cart…</p>
        ) : error ? (
          <p className="error-note drawer-pad">{error}</p>
        ) : !signedIn ? (
          <div className="drawer-pad">
            <p className="muted">Sign in to view your cart and check out.</p>
            <Link className="button primary" href="/login" onClick={onClose}>Sign in</Link>
          </div>
        ) : items.length === 0 ? (
          <div className="drawer-pad">
            <p className="muted">Your cart is empty.</p>
            <Link className="button primary" href="/products" onClick={onClose}>Shop products</Link>
          </div>
        ) : (
          <>
            <ul className="drawer-items">
              {items.map((item: any) => (
                <li key={item.cartItemId ?? item.id ?? item.productId}>
                  <div className="drawer-item-top">
                    <Link href={`/products/${item.productId}`} onClick={onClose}>{item.name}</Link>
                    <button type="button" className="linklike" onClick={() => removeItem(item.cartItemId ?? item.id)}>Remove</button>
                  </div>
                  <div className="drawer-item-row">
                    <div className="drawer-item-qty">
                      <button
                        type="button"
                        onClick={() => setQuantity(item.cartItemId ?? item.id, Math.max(1, item.quantity - 1))}
                        aria-label="Decrease quantity"
                      >
                        &minus;
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity(item.id, item.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <strong>{formatNaira(Number(item.price) * item.quantity)}</strong>
                  </div>
                </li>
              ))}
            </ul>
            <footer className="drawer-foot">
              <p>Subtotal <strong>{formatNaira(subtotal)}</strong></p>
              <p className="muted small-note">Shipping and taxes calculated at checkout.</p>
              <Link className="button primary wide" href="/checkout" onClick={onClose}>Proceed to checkout</Link>
              <Link className="ghost-link" href="/cart" onClick={onClose}>View full cart</Link>
            </footer>
          </>
        )}
      </aside>
    </>
  );
}
