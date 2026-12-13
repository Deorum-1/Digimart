import { formatNaira } from "../lib/api.js";
import { Link } from "react-router-dom";

export function ProductCard({ product }) {
  const price = Number(product.salePrice ?? product.price);
  const compareAt = product.salePrice ? Number(product.price) : null;
  return (
    <article className="product-card">
      <Link to={`/products/${product.id}`} className="product-visual">
        <span className="product-tag">{product.brand ?? "Enterprise"}</span>
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.name} loading="lazy" />
        ) : (
          <div className="device-shape"><span /><span /><span /></div>
        )}
        {product.stock === 0 && <em className="out-badge">Out of stock</em>}
      </Link>
      <div className="product-info">
        <small>{product.sku}</small>
        <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
        <div className="price">
          {formatNaira(price)}
          {compareAt && compareAt > price && <s>{formatNaira(compareAt)}</s>}
        </div>
        <Link className="button primary" to={`/products/${product.id}`}>View product</Link>
      </div>
    </article>
  );
}

export function Spinner({ label = "Loading..." }) {
  return <p className="muted state-note">{label}</p>;
}

export function ErrorNote({ error }) {
  if (!error) return null;
  return <p className="error-note">{error}</p>;
}

export function SuccessNote({ children }) {
  if (!children) return null;
  return <p className="success-note">{children}</p>;
}

export function Field({ label, value, onChange, type = "text", children, ...rest }) {
  return (
    <label className="field">
      <span>{label}</span>
      {onChange || value !== undefined ? (
        <input type={type} value={value ?? ""} onChange={onChange} {...rest} />
      ) : (
        children
      )}
    </label>
  );
}

export function EmptyState({ title, hint, action }) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {hint && <p className="muted">{hint}</p>}
      {action}
    </div>
  );
}

export function StatusPill({ status }) {
  const tone = ["VERIFIED", "SUCCESS", "COMPLETED", "DELIVERED", "ACTIVE", "ACCEPTED"]
    .includes(status) ? "ok" : ["REJECTED", "FAILED", "SUSPENDED", "CANCELLED", "REMOVED"]
    .includes(status) ? "bad" : "pending";
  return <span className={`status-pill ${tone}`}>{String(status ?? "").replaceAll("_", " ")}</span>;
}
