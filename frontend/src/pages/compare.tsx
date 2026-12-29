import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api, formatNaira, hasSession } from "../lib/api";
import { clearCompare, getCompareIds, removeCompare } from "../lib/compare";
import { EmptyState, ErrorNote, Spinner } from "../components/ui";
import SmartImage from "../components/SmartImage";
import { useAuth } from "../lib/auth";

export default function Compare() {
  const router = useRouter();
  const { ready, user } = useAuth();
  const [products, setProducts] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    if (ready) getCompareIds(true).then((nextIds) => setIds(nextIds));
  }, [ready, user]);

  useEffect(() => {
    if (ids.length === 0) {
      setProducts([]);
      return;
    }
    setProducts(null);
    Promise.all(
      ids.map((id) =>
        api(`/api/products/${id}`).then((body: any) => body?.data ?? null).catch(() => null),
      ),
    ).then((results) => {
      setProducts(results.filter(Boolean));
    });
  }, [ids]);

  const requireAuth = () => {
    if (hasSession()) return true;
    router.push({ pathname: "/login", query: { from: "/compare" } });
    return false;
  };

  const addToCart = async (productId: string) => {
    if (!requireAuth()) return;
    try {
      await api("/api/cart", { method: "POST", body: { productId, quantity: 1 } });
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  };

  const drop = async (productId: string) => {
    await removeCompare(productId);
    setIds(await getCompareIds(true));
  };

  return (
    <main className="container section">
      <span className="eyebrow">Catalogue</span>
      <h1>Compare products</h1>
      <p className="muted">Up to four products side by side. Your list is saved on this device.</p>
      <ErrorNote error={error} />
      {products === null ? (
        <Spinner />
      ) : products.length === 0 ? (
        <EmptyState
          title="Nothing to compare yet"
          hint="Open the catalogue and click Compare on the products you want to weigh against each other."
          action={<Link className="button primary" href="/products">Browse products</Link>}
        />
      ) : (
        <div className="compare-wrap">
          <table className="compare-table">
            <tbody>
              <tr>
                <th scope="row">Product</th>
                {products.map((product) => (
                  <td key={product.id}>
                    <div className="compare-product">
                      <Link href={`/products/${product.id}`} className="compare-visual">
                        {product.imageUrl ? (
                          <SmartImage src={product.imageUrl} alt={product.name} loading="lazy" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="device-shape"><span /><span /><span /></div>
                        )}
                      </Link>
                      <Link href={`/products/${product.id}`}><strong>{product.name}</strong></Link>
                      <button type="button" className="linklike danger" onClick={() => drop(product.id)}>
                        Remove
                      </button>
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Price</th>
                {products.map((product) => (
                  <td key={product.id}><strong>{formatNaira(product.salePrice ?? product.price)}</strong></td>
                ))}
              </tr>
              <tr>
                <th scope="row">Brand</th>
                {products.map((product) => (
                  <td key={product.id}>{product.brand ?? "—"}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">SKU</th>
                {products.map((product) => (
                  <td key={product.id}>{product.sku ?? "—"}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Availability</th>
                {products.map((product) => (
                  <td key={product.id}>{product.stock > 0 ? `In stock (${product.stock})` : "Out of stock"}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Condition</th>
                {products.map((product) => (
                  <td key={product.id}>{product.condition === "USED" ? "Refurbished" : "Original New"}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Description</th>
                {products.map((product) => (
                  <td key={product.id} className="compare-desc">{product.description ?? "—"}</td>
                ))}
              </tr>
              <tr>
                <th scope="row" />
                {products.map((product) => (
                  <td key={product.id}>
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => addToCart(product.id)}
                      disabled={product.stock === 0}
                    >
                      {product.stock === 0 ? "Out of stock" : "Add to Cart"}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <button type="button" className="linklike" onClick={async () => { await clearCompare(); setIds([]); }}>
            Clear comparison list
          </button>
        </div>
      )}
    </main>
  );
}
