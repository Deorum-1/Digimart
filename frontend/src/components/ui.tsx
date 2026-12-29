import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { api, formatNaira, hasSession } from "../lib/api";
import Link from "next/link";
import { CART_EVENT, COMPARE_EVENT, addCompare, getCompareIds, isCompared, removeCompare } from "../lib/compare";
import { WISHLIST_EVENT, isWishlisted, loadWishlist, toggleWishlist } from "../lib/wishlist";
import SmartImage from "./SmartImage";
import { useAuth } from "../lib/auth";

export function ProductCard({ product }: any) {
  const price = Number(product.salePrice ?? product.price);
  const compareAt = product.salePrice ? Number(product.price) : null;
  return (
    <article className="product-card">
      <Link href={`/products/${product.id}`} className="product-visual">
        <span className="product-tag">{product.brand ?? "Enterprise"}</span>
        {product.imageUrl ? (
          <SmartImage src={product.imageUrl} alt={product.name} loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="device-shape"><span /><span /><span /></div>
        )}
        {product.stock === 0 && <em className="out-badge">Out of stock</em>}
      </Link>
      <div className="product-info">
        <small>{product.sku}</small>
        <h3><Link href={`/products/${product.id}`}>{product.name}</Link></h3>
        <div className="price">
          {formatNaira(price)}
          {compareAt && compareAt > price && <s>{formatNaira(compareAt)}</s>}
        </div>
        <Link className="button primary" href={`/products/${product.id}`}>View product</Link>
      </div>
    </article>
  );
}

export function ProductListRow({ product, onRemoveWishlist }: any) {
  const router = useRouter();
  const { user, ready } = useAuth();
  const price = Number(product.salePrice ?? product.price);
  const compareAt = product.salePrice ? Number(product.price) : null;
  const discount = compareAt && compareAt > price
    ? Math.round(((compareAt - price) / compareAt) * 100)
    : null;
  const [cartState, setCartState] = useState<"idle" | "busy" | "added">("idle");
  const [wishlisted, setWishlisted] = useState(false);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [compared, setCompared] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const syncCompare = () => setCompared(isCompared(product.id));
    const syncWishlist = () => setWishlisted(isWishlisted(product.id));
    getCompareIds().then(() => setCompared(isCompared(product.id)));
    loadWishlist().then(() => setWishlisted(isWishlisted(product.id)));
    window.addEventListener(COMPARE_EVENT, syncCompare);
    window.addEventListener(WISHLIST_EVENT, syncWishlist);
    return () => {
      window.removeEventListener(COMPARE_EVENT, syncCompare);
      window.removeEventListener(WISHLIST_EVENT, syncWishlist);
    };
  }, [product.id, ready, user]);

  const requireAuth = () => {
    if (hasSession()) return true;
    router.push({ pathname: "/login", query: { from: `/products/${product.id}` } });
    return false;
  };

  const addToCart = async () => {
    if (!requireAuth() || cartState === "busy") return;
    setCartState("busy");
    try {
      await api("/api/cart", { method: "POST", body: { productId: product.id, quantity: 1 } });
      window.dispatchEvent(new Event(CART_EVENT));
      setCartState("added");
    } catch {
      setCartState("idle");
    }
  };

  const onWishlistToggle = async () => {
    if (wishlistBusy) return;
    if (!requireAuth()) return;
    setWishlistBusy(true);
    const result = await toggleWishlist(product.id);
    setWishlistBusy(false);
    if (result !== "auth") setWishlisted(result === "added");
  };

  const toggleCompare = async () => {
    if (compared) {
      await removeCompare(product.id);
      setCompared(false);
      return;
    }
    if (await addCompare(product.id)) setCompared(true);
  };

  return (
    <article className="product-row">
      <Link href={`/products/${product.id}`} className="product-row-visual">
        {product.imageUrl ? (
          <SmartImage src={product.imageUrl} alt={product.name} loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="device-shape"><span /><span /><span /></div>
        )}
      </Link>
      <div className="product-row-info">
        <h3><Link href={`/products/${product.id}`}>{product.name}</Link></h3>
        <div className="product-row-meta">
          <span className="sku-chip">{product.sku}</span>
          {product.brand && <span>{product.brand}</span>}
          {product.stock === 0 && <em className="row-out">Out of stock</em>}
        </div>
        <p className="condition-line">Condition: <span>Original New</span></p>
        {product.description && <p className="product-row-desc">{product.description}</p>}
      </div>
      <div className="product-row-buy">
        {compareAt && compareAt > price && <s className="list-price">{formatNaira(compareAt)}</s>}
        <span className="row-price">
          {formatNaira(price)}
          {discount && <em className="row-off"> ({discount}% off)</em>}
        </span>
        <button
          type="button"
          className={cartState === "added" ? "quote-btn added" : "quote-btn"}
          onClick={addToCart}
          disabled={product.stock === 0}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="9" cy="21" r="1.6" />
            <circle cx="19" cy="21" r="1.6" />
            <path d="M2.5 3h2l2.6 12.4a1.6 1.6 0 0 0 1.6 1.3h9.6a1.6 1.6 0 0 0 1.6-1.3L21.5 7H6" />
          </svg>
          {product.stock === 0
            ? "Out of stock"
            : cartState === "added" ? "Added to cart" : cartState === "busy" ? "Adding…" : "Add to Cart"}
        </button>
        <div className="product-row-links">
          <button
            type="button"
            className={wishlisted ? "row-link added" : "row-link"}
            onClick={onWishlistToggle}
            aria-pressed={wishlisted}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill={wishlisted ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" />
            </svg>
            {wishlisted ? "Wishlisted" : "Wishlist"}
          </button>
          <button type="button" className={compared ? "row-link added" : "row-link"} onClick={toggleCompare} aria-pressed={compared}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="4" width="8" height="12" rx="1" />
              <rect x="13" y="8" width="8" height="12" rx="1" />
            </svg>
            {compared ? "Compared" : "Compare"}
          </button>
          {onRemoveWishlist && (
            <button type="button" className="row-link" onClick={() => onRemoveWishlist(product.id)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <line x1="5" y1="5" x2="19" y2="19" />
                <line x1="19" y1="5" x2="5" y2="19" />
              </svg>
              Remove
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

// Placeholder cards shown while a filtered result set loads, so the page
// keeps its shape instead of flashing empty.
export function SkeletonCard() {
  return (
    <div className="product-card skeleton-card" aria-hidden="true">
      <div className="skeleton skeleton-visual" />
      <div className="product-info">
        <div className="skeleton skeleton-line short" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line short" />
      </div>
    </div>
  );
}

export function SkeletonRow() {
  return (
    <div className="product-row skeleton-card" aria-hidden="true">
      <div className="skeleton skeleton-visual" />
      <div className="product-row-info">
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line short" />
      </div>
      <div className="product-row-buy">
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line short" />
      </div>
    </div>
  );
}

export function Spinner({ label = "Loading..." }: any) {
  return <p className="muted state-note">{label}</p>;
}

export function ErrorNote({ error }: any) {
  if (!error) return null;
  return <p className="error-note">{error}</p>;
}

export function SuccessNote({ children }: any) {
  if (!children) return null;
  return <p className="success-note">{children}</p>;
}

export function Field({ label, value, onChange, type = "text", error, id, children, ...rest }: any) {
  const errorId = id ? `${id}-error` : undefined;
  return (
    <label className={error ? "field has-error" : "field"}>
      <span>{label}</span>
      {onChange || value !== undefined ? (
        <input type={type} value={value ?? ""} onChange={onChange} {...rest} />
      ) : (
        children
      )}
      {error && <small className="field-error" id={errorId} role="alert">{error}</small>}
    </label>
  );
}

export function EmptyState({ title, hint, action }: any) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {hint && <p className="muted">{hint}</p>}
      {action}
    </div>
  );
}

export function StatusPill({ status }: any) {
  const tone = ["VERIFIED", "SUCCESS", "COMPLETED", "DELIVERED", "ACTIVE", "ACCEPTED"]
    .includes(status) ? "ok" : ["REJECTED", "FAILED", "SUSPENDED", "CANCELLED", "REMOVED"]
    .includes(status) ? "bad" : "pending";
  return <span className={`status-pill ${tone}`}>{String(status ?? "").replaceAll("_", " ")}</span>;
}
