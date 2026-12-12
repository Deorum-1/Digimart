import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { ErrorNote, Spinner, EmptyState, ProductCard } from "../components/ui.jsx";

export default function Wishlist() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = () => {
    api("/api/completion/wishlist")
      .then(async (body) => {
        const items = body?.data ?? [];
        const details = await Promise.all(
          items.map((item) =>
            api(`/api/products/${item.productId}`).then((r) => r?.data ?? null).catch(() => null),
          ),
        );
        setProducts(details.filter(Boolean));
      })
      .catch((err) => setError(err.message));
  };
  useEffect(load, []);

  const remove = async (productId) => {
    setError(""); setNotice("");
    try {
      await api(`/api/completion/wishlist/${productId}`, { method: "DELETE" });
      setNotice("Removed from wishlist.");
      setProducts((list) => list.filter((p) => p.id !== productId));
    } catch (err) { setError(err.message); }
  };

  return (
    <main className="container section">
      <div className="row-between">
        <h1>Wishlist</h1>
        {notice && <span className="success-note">{notice}</span>}
      </div>
      <ErrorNote error={error} />
      {products === null ? <Spinner /> : products.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          hint="Tap the heart on any product to save it here for later."
          action={<Link className="button primary" to="/products">Shop products</Link>}
        />
      ) : (
        <div className="product-grid">
          {products.map((product) => (
            <div key={product.id} className="wishlist-cell">
              <ProductCard product={product} />
              <button type="button" className="linklike danger" onClick={() => remove(product.id)}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
