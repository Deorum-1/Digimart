import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api, formatNaira, hasSession } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ErrorNote, Spinner, StatusPill, SuccessNote, Field, ProductListRow } from "@/components/ui";
import Seo from "@/components/Seo";
import SmartImage from "@/components/SmartImage";

export default function ProductDetail() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { user, ready } = useAuth();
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
  const [tab, setTab] = useState<"description" | "specs" | "shipping">("description");
  const [related, setRelated] = useState<any[]>([]);
  const [activeImage, setActiveImage] = useState<string | null>(null);

  const hasDescription = Boolean(product?.description);
  const activeTab = tab === "description" && !hasDescription ? "specs" : tab;

  const loadReviews = () => {
    api(`/api/reviews/product/${id}`).catch(() => null).then((body: any) => {
      setReviews(body?.data?.reviews ?? []);
    });
  };

  useEffect(() => {
    setLoading(true);
    setInWishlist(false);
    setActiveImage(null);
    Promise.all([
      api(`/api/products/${id}`),
      api(`/api/products/${id}/media`).catch(() => null),
      api(`/api/products/${id}/specifications`).catch(() => null),
      api(`/api/products/${id}/variants`).catch(() => null),
      api(`/api/reviews/product/${id}`).catch(() => null),
    ])
      .then(([detail, mediaBody, specBody, variantBody, reviewBody]: any[]) => {
        setProduct(detail?.data ?? null);
        setMedia(mediaBody?.data ?? []);
        setSpecs(specBody?.data ?? []);
        setVariants(variantBody?.data ?? []);
        setReviews(reviewBody?.data?.reviews ?? []);
        const detailData = detail?.data;
        if (detailData?.categoryId) {
          api(`/api/products/search?categoryId=${detailData.categoryId}&pageSize=12&sort=newest`)
            .then((body: any) =>
              setRelated((body?.data ?? []).filter((item: any) => item.id !== id).slice(0, 4)))
            .catch(() => setRelated([]));
        } else {
          setRelated([]);
        }
      })
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!ready || !id) return;
    if (!user) {
      setInWishlist(false);
      return;
    }

    let cancelled = false;
    api("/api/completion/wishlist")
      .then((body: any) => {
        if (!cancelled) {
          setInWishlist(
            (body?.data ?? []).some((item: any) => item.productId === id),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setInWishlist(false);
      });
    api("/api/completion/recently-viewed", {
      method: "POST",
      body: { productId: id },
    }).catch(() => null);

    return () => {
      cancelled = true;
    };
  }, [id, ready, user]);

  const addToCart = async () => {
    setError("");
    setNotice("");
    if (!hasSession()) {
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
    if (!hasSession()) {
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
      <Seo
        title={product.name}
        description={product.description ?? `${product.name} — ${formatNaira(price)} at Digimart. ${product.stock > 0 ? "In stock" : "Out of stock"} with nationwide delivery across Nigeria.`}
        path={`/products/${product.id}`}
        image={product.imageUrl}
        product={product}
      />
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href="/products">Products</Link>
        {product.categorySlug && (
          <>
            {" / "}
            <Link href={`/categories/${product.categorySlug}`}>{product.categoryName ?? "Category"}</Link>
          </>
        )}
        {" / "}
        <span>{product.name}</span>
      </nav>

      <div className="detail-grid">
        <div className="detail-media">
          <div className="detail-zoom">
            <SmartImage
              src={activeImage ?? product.imageUrl ?? media[0]?.url ?? ""}
              alt={product.name}
              referrerPolicy="no-referrer"
            />
          </div>
          {media.length > 0 && (
            <div className="thumb-row">
              {[product.imageUrl, ...media.map((item: any) => item.url ?? item.imageUrl)]
                .filter(Boolean)
                .filter((url: string, index: number, all: string[]) => all.indexOf(url) === index)
                .slice(0, 6)
                .map((url: string) => (
                  <button
                    key={url}
                    type="button"
                    className={url === (activeImage ?? product.imageUrl) ? "thumb active" : "thumb"}
                    onClick={() => setActiveImage(url)}
                    aria-label="View product image"
                  >
                    <SmartImage src={url} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  </button>
                ))}
            </div>
          )}
        </div>

        <div className="detail-info">
          <span className="product-tag">
            {product.brandSlug ? (
              <Link href={`/brands/${product.brandSlug}`}>{product.brandName ?? product.brand}</Link>
            ) : (
              product.brandName ?? product.brand
            )}
          </span>
          <h1>{product.name}</h1>
          <p className="muted">SKU {product.sku} · MPN {product.manufacturerPartNumber ?? "—"} · Condition {product.condition ?? "NEW"}</p>
          <div className="price large">{formatNaira(price)}
            {product.salePrice && <s>{formatNaira(product.price)}</s>}
          </div>
          <p><StatusPill status={product.stock > 0 ? "ACTIVE" : "REJECTED"} />
            <span className="muted"> {product.stock > 0 ? `${product.stock} in stock` : "Currently out of stock"}</span></p>

          <div className="detail-tabs">
            <div className="tab-row" role="tablist">
              {hasDescription && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "description"}
                  className={activeTab === "description" ? "active" : ""}
                  onClick={() => setTab("description")}
                >
                  Description
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "specs"}
                className={activeTab === "specs" ? "active" : ""}
                onClick={() => setTab("specs")}
              >
                Specifications
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "shipping"}
                className={activeTab === "shipping" ? "active" : ""}
                onClick={() => setTab("shipping")}
              >
                Shipping &amp; returns
              </button>
            </div>
            <div className="tab-panel">
              {activeTab === "description" ? (
                <p className="detail-desc">{product.description}</p>
              ) : activeTab === "specs" ? (
                specs.length > 0 ? (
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
                ) : (
                  <p className="muted">No specifications have been added for this product yet.</p>
                )
              ) : (
                <div className="shipping-info">
                  <p><strong>Delivery:</strong> 2&ndash;5 business days nationwide. Large deployments can be scheduled with our logistics desk at checkout or via quotation.</p>
                  <p><strong>Pickup:</strong> Collect from our Lagos office at no extra cost &mdash; choose pickup when checking out and we will confirm readiness by email or WhatsApp.</p>
                  <p><strong>Returns:</strong> Report faults within 7 days of delivery for a replacement or refund. Items must be in original packaging with all accessories. Opened software, licences and special-order items are not returnable.</p>
                  <p><strong>Warranty:</strong> Covered by the manufacturer&rsquo;s warranty. Reach our support desk and we handle the claim for you.</p>
                </div>
              )}
            </div>
          </div>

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

        </div>
      </div>

      <div className="mobile-buy-bar">
        <span className="mobile-buy-price">{formatNaira(price)}</span>
        <button
          type="button"
          className="button primary"
          onClick={addToCart}
          disabled={product.stock === 0}
        >
          {product.stock > 0 ? "Add to cart" : "Out of stock"}
        </button>
      </div>

      {related.length > 0 && (
        <section className="section">
          <h2>Related products</h2>
          <div className="product-list">
            {related.map((item: any) => (
              <ProductListRow key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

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
