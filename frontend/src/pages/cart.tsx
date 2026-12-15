import { useEffect, useState } from "react";
import Link from "next/link";
import { api, formatNaira } from "@/lib/api";
import { EmptyState, ErrorNote, Spinner } from "@/components/ui";

export default function Cart() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const loadCart = () => {
    api("/api/cart")
      .then((body: any) => setItems(body?.data?.items ?? []))
      .catch((err: any) => setError(err.message));
  };

  useEffect(loadCart, []);

  const setQuantity = async (itemId: any, quantity: any) => {
    setError("");
    try {
      await api(`/api/cart/${itemId}`, { method: "PUT", body: { quantity } });
      loadCart();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const removeItem = async (itemId: any) => {
    setError("");
    try {
      await api(`/api/cart/${itemId}`, { method: "DELETE" });
      loadCart();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const clearCart = async () => {
    setError("");
    try {
      await api("/api/cart", { method: "DELETE" });
      loadCart();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (items === null) {
    return <main className="container section"><Spinner /></main>;
  }

  const subtotal = items.reduce((sum: number, item: any) => sum + Number(item.price) * item.quantity, 0);

  return (
    <main className="container section narrow">
      <h1>Your cart</h1>
      <ErrorNote error={error} />
      {items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          hint="Browse the catalogue and add products to get started."
          action={<Link className="button primary" href="/products">Shop products</Link>}
        />
      ) : (
        <>
          <table className="cart-table">
            <thead>
              <tr><th>Product</th><th>Price</th><th>Quantity</th><th>Total</th><th /></tr>
            </thead>
            <tbody>
              {items.map((item: any) => (
                <tr key={item.cartItemId ?? item.id ?? item.productId}>
                  <td>
                    <Link href={`/products/${item.productId}`}>{item.name}</Link>
                    <small className="muted block">{item.productId.slice(0, 8)}…</small>
                  </td>
                  <td>{formatNaira(item.price)}</td>
                  <td>
                    <input
                      className="qty-input"
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(event) => setQuantity(item.cartItemId ?? item.id, Math.max(1, Number(event.target.value) || 1))}
                    />
                  </td>
                  <td><strong>{formatNaira(Number(item.price) * item.quantity)}</strong></td>
                  <td>
                    <button type="button" className="linklike" onClick={() => removeItem(item.cartItemId ?? item.id)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="cart-summary">
            <div>
              <button type="button" className="linklike" onClick={clearCart}>Clear cart</button>
            </div>
            <div className="cart-total">
              <p>Subtotal <strong>{formatNaira(subtotal)}</strong></p>
              <p className="muted">Shipping and taxes calculated at checkout.</p>
              <Link className="button primary wide" href="/checkout">Proceed to checkout</Link>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
