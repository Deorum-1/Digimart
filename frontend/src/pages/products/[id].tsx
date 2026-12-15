import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api, formatNaira, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ErrorNote, Spinner, StatusPill, SuccessNote, Field } from "@/components/ui";

export default function ProductDetail() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { user } = useAuth();
  const [product, setProduct] = useState(null);
  const [media, setMedia] = useState([]);
  const [specs, setSpecs] = useState([]);
  const [variants, setVariants] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [inWishlist, setInWishlist] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: "" });
  const [reviewNote, setReviewNote] = useState("");

  const loadReviews = () => {
    api(`/api/reviews/product/${id}`).catch(() => null).then((body: any) => {
      setReviews(body?.data?.reviews ?? []);
    });
  };

  useEffect(() => {
    setLoading(true);
    setInWishlist(false);
    Promise.all([
      api(`/api/products/${id}`),
      api(`/api/products/${id}/media`).catch(() => null),
      api(`/api/products/${id}/specifications`).catch(() => null),
      api(`/api/products/${id}/variants`).catch(() => null),
      api(`/api/reviews/product/${id}`).catch(() => null),
      getToken() ? api("/api/completion/wishlist").catch(() => null) : Promise.resolve(null),
    ])
      .then(([detail, mediaBody, specBody, variantBody, reviewBody, wishlistBody]: any[]) => {
        setProduct(detail?.data ?? null);
        setMedia(mediaBody?.data ?? []);
        setSpecs(specBody?.data ?? []);
        setVariants(variantBody?.data ?? []);
        setReviews(reviewBody?.data?.reviews ?? []);
        if (wishlistBody?.data) {
          setInWishlist(wishlistBody.data.some((item: any) => item.productId === id));
        }
      })
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));

    if (getToken()) {
      api("/api/completion/recently-viewed", { method: "POST", body: { productId: id } }).catch(() => null);
    }
  }, [id]);

  const addToCart = async () => {
    setError("");
    setNotice("");
    if (!getToken()) {
      router.push({ pathname: "/login", query: { from: `/products/${id}` } });
      return;
    }
    try {
      await api("/api/cart", { method: "POST", body: { productId: id, quantity } });
      setNotice("Added to your cart.");
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleWishlist = async () => {
    setError(""); setNotice("");
    if (!getToken()) {
      router.push({ pathname: "/login", query: { from: `/products/${id}` } });
      return;
    }
    try {
      if (inWishlist) {
        await api(`/api/completion/wishlist/${id}`, { method: "DELETE" });
        setInWishlist(false);
        setNotice("Removed from wishlist.");
      } else {
        await api("/api/completion/wishlist", { method: "POST", body: { productId: id } });
        setInWishlist(true);
        setNotice("Saved to your wishlist.");
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const submitReview = async (e: any) => {
    e.preventDefault();
    setError(""); setReviewNote("");
    try {
      await api("/api/reviews", {
        method: "POST",
        body: { productId: id, rating: Number(reviewForm.rating), comment: reviewForm.comment || undefined },
      });
      setReviewNote("Thanks! Your review has been submitted.");
      setReviewForm({ rating: 5, comment: "" });
      loadReviews();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return <main className="container section"><Spinner /></main>;
  }
  if (!product) {
    return (
      <main className="container section">
        <ErrorNote error={error || "Product not found."} />
        <Link href="/products">Back to catalogue</Link>
      </main>
    );
  }

  const price = Number(product.salePrice ?? product.price);

  return (
    <main className="container section">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/products">Products</Link> / <span>{product.name}</span>
      </nav>

      <div className="detail-grid">
        <div className="detail-media">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} />
          ) : media.length > 0 ? (
            <img src={media[0].url ?? media[0].imageUrl} alt={product.name} />
          ) : (
            <div className="device-shape large"><span /><span /><span /></div>
          )}
          {media.length > 1 && (
            <div className="thumb-row">
              {media.slice(0, 4).map((item: any) => (
                <img key={item.id} src={item.url ?? item.imageUrl} alt="" />
              ))}
            </div>
          )}
        </div>

        <div className="detail-info">
          <span className="product-tag">{product.brand}</span>
          <h1>{product.name}</h1>
          <p className="muted">SKU {product.sku} · MPN {product.manufacturerPartNumber ?? "—"}</p>
          <div className="price large">{formatNaira(price)}
            {product.salePrice && <s>{formatNaira(product.price)}</s>}
          </div>
          <p><StatusPill status={product.stock > 0 ? "ACTIVE" : "REJECTED"} />
            <span className="muted"> {product.stock > 0 ? `${product.stock} in stock` : "Currently out of stock"}</span></p>

          {product.description && <p className="detail-desc">{product.description}</p>}

          <div className="detail-actions">
            <label className="field inline">
              <span>Qty</span>
              <input
                type="number"
                min="1"
                max={Math.max(product.stock, 1)}
                value={quantity}
                onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
              />
            </label>
            <button
              type="button"
              className="button primary"
              onClick={addToCart}
              disabled={product.stock === 0}
            >
              Add to cart
            </button>
            <button type="button" className="button secondary" onClick={toggleWishlist}>
              {inWishlist ? "♥ In wishlist" : "♡ Add to wishlist"}
            </button>
            <Link className="button secondary" href="/quote">Request bulk quote</Link>
          </div>
          <ErrorNote error={error} />
          {notice && <p className="success-note">{notice} <Link href="/cart">View cart</Link></p>}

          {variants.length > 0 && (
            <div className="detail-block">
              <h3>Options</h3>
              <ul className="spec-list">
                {variants.map((variant: any) => (
                  <li key={variant.id}>
                    {Object.entries(variant)
                      .filter(([key]) => !["id", "productId", "createdAt", "updatedAt"].includes(key))
                      .map(([key, value]) => `${key}: ${value ?? "—"}`)
                      .join(" · ")}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {specs.length > 0 && (
            <div className="detail-block">
              <h3>Technical specifications</h3>
              <table className="spec-table">
                <tbody>
                  {specs.map((spec: any) => (
                    <tr key={spec.id}>
                      <th>{spec.name}</th>
                      <td>{spec.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <section className="section">
        <h2>Customer reviews</h2>
        {reviews.length === 0 ? (
          <p className="muted">No reviews yet for this product.</p>
        ) : (
          <div className="review-list">
            {reviews.map((review: any) => (
              <article key={review.id} className="review-card">
                <header>
                  <strong>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</strong>
                  <StatusPill status={review.status ?? "PUBLISHED"} />
                </header>
                {review.title && <h3>{review.title}</h3>}
                <p>{review.comment ?? review.body}</p>
              </article>
            ))}
          </div>
        )}

        {user && (
          <form onSubmit={submitReview} className="panel block review-form">
            <h3>Write a review</h3>
            <SuccessNote note={reviewNote} />
            <label className="field">
              Rating
              <select
                value={reviewForm.rating}
                onChange={(e) => setReviewForm((f: any) => ({ ...f, rating: e.target.value }))}
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>{"★".repeat(value)} ({value})</option>
                ))}
              </select>
            </label>
            <Field
              label="Comment"
              value={reviewForm.comment}
              onChange={(e: any) => setReviewForm((f: any) => ({ ...f, comment: e.target.value }))}
            />
            <button className="button primary" type="submit">Submit review</button>
          </form>
        )}
      </section>
    </main>
  );
}
