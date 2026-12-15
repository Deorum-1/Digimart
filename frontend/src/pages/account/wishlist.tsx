import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { invalidateWishlist } from "@/lib/wishlist";
import RequireAuth from "@/components/RequireAuth";
import { ErrorNote, Spinner, EmptyState, ProductListRow } from "@/components/ui";

function Wishlist() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = () => {
    api("/api/completion/wishlist")
      .then(async (body: any) => {
        const items = body?.data ?? [];
        const details = await Promise.all(
          items.map((item: any) =>
            api(`/api/products/${item.productId}`).then((r: any) => r?.data ?? null).catch(() => null),
          ),
        );
        setProducts(details.filter(Boolean));
      })
      .catch((err: any) => setError(err.message));
  };
  useEffect(() => { load(); }, []);

  const remove = async (productId: any) => {
    setError(""); setNotice("");
    try {
      await api(`/api/completion/wishlist/${productId}`, { method: "DELETE" });
      invalidateWishlist();
      setNotice("Removed from wishlist.");
      setProducts((list: any) => list.filter((p: any) => p.id !== productId));
    } catch (err: any) { setError(err.message); }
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
          action={<Link className="button primary" href="/products">Shop products</Link>}
        />
      ) : (
        <div className="product-list">
          {products.map((product: any) => (
            <ProductListRow key={product.id} product={product} onRemoveWishlist={remove} />
          ))}
        </div>
      )}
    </main>
  );
}

export default function WishlistPage() {
  return (
    <RequireAuth>
      <Wishlist />
    </RequireAuth>
  );
}
