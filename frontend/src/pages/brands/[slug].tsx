import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api } from "../../lib/api";
import { findBrand, brandContent } from "../../lib/brands";
import { useQueryParams } from "../../lib/useQueryParams";
import { ProductListRow, ErrorNote, Spinner, EmptyState } from "../../components/ui";

const SORTS = [
  ["relevance", "Position"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["newest", "Newest"],
];
const PAGE_SIZES = [10, 15, 20, 25];

export default function Brand() {
  const router = useRouter();
  const slug = typeof router.query.slug === "string" ? router.query.slug : "";
  const { params, setParams } = useQueryParams();
  const brand = router.isReady ? findBrand(slug) : null;
  const [data, setData] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [priceDraft, setPriceDraft] = useState({ minPrice: "", maxPrice: "" });

  const page = Number(params.get("page") ?? 1);
  const sort = params.get("sort") ?? "relevance";
  const limit = Number(params.get("show") ?? 10);
  const query = {
    q: params.get("q") ?? "",
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
  };

  useEffect(() => {
    api("/api/categories")
      .then((body: any) => setCategories((body?.data ?? []).filter((category: any) => !category.parentId)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!brand) return;
    setLoading(true);
    setError("");
    const search = new URLSearchParams();
    search.set("brand", brand.name);
    for (const [key, value] of Object.entries(query)) {
      if (value) search.set(key, value);
    }
    search.set("sort", sort);
    search.set("page", String(page));
    search.set("limit", String(limit));
    api(`/api/products/search?${search}`)
      .then((body: any) => setData(body))
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, params, router.isReady]);

  useEffect(() => {
    setPriceDraft({
      minPrice: params.get("minPrice") ?? "",
      maxPrice: params.get("maxPrice") ?? "",
    });
  }, [params]);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  const applyPrice = (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    const next = new URLSearchParams(params);
    if (priceDraft.minPrice) next.set("minPrice", priceDraft.minPrice);
    else next.delete("minPrice");
    if (priceDraft.maxPrice) next.set("maxPrice", priceDraft.maxPrice);
    else next.delete("maxPrice");
    next.delete("page");
    setParams(next);
  };

  if (!router.isReady) return <main className="container section"><Spinner /></main>;

  if (!brand) {
    return (
      <main className="container section">
        <EmptyState
          title="Brand not found"
          hint="Browse the full catalogue instead."
          action={<Link className="button primary" href="/products">All products</Link>}
        />
      </main>
    );
  }

  const content = brandContent(brand.name);
  const products = data?.data ?? [];
  const pagination = data?.pagination ?? { total: 0, page: 1, totalPages: 1 };

  return (
    <main className="container section catalog">
      <nav className="brand-crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <strong>{brand.name}</strong>
      </nav>

      <header className="brand-hero">
        <div className="brand-hero-main">
          <div className="brand-hero-head">
            {brand.logo && <img className="brand-hero-logo" src={brand.logo} alt={brand.name} />}
            <h1>{brand.name}</h1>
          </div>
          <p className="brand-intro">{content.intro}</p>

          <h2>{brand.name} Features &amp; Benefits</h2>
          <ul className="brand-features">
            {content.features.map((feature: string) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>

          <h2>Why {brand.name}?</h2>
          <p className="brand-why">{content.why}</p>

          <h2>Learn more:</h2>
          <div className="brand-learn">
            {content.learnMore.map(([label, term]: [string, string]) => (
              <Link key={label} href={`/products?brand=${encodeURIComponent(brand.name)}&q=${encodeURIComponent(term)}`}>
                {label}
              </Link>
            ))}
          </div>
        </div>
        <aside className="experts-card">
          <h3>Ask Our Experts</h3>
          <strong>Project Solutions &amp; Tech.</strong>
          <Link className="button primary" href="/quote">Project Inquiry</Link>
          <p>
            <strong>Get Advice:</strong>{" "}
            <Link href="/support">Live Chat</Link> | <a href="tel:+2348000000000">Phone</a> | <Link href="/contact">Email</Link>
          </p>
        </aside>
      </header>

      <button type="button" className="filters-toggle" onClick={() => setShowFilters(!showFilters)}>
        {showFilters ? "Hide filters" : "Show filters"}
      </button>
      <aside className={showFilters ? "filters open" : "filters brand-side"}>
        <h3>Categories</h3>
        <nav className="brand-side-cats">
          {categories.map((category: any) => (
            <Link key={category.id} href={`/categories/${category.slug}`}>{category.name}</Link>
          ))}
        </nav>
        <h3>Shopping Options</h3>
        <span className="brand-side-label">Price</span>
        <form className="brand-price-form" onSubmit={applyPrice}>
          <div className="field-row">
            <label className="field">
              <span>Min</span>
              <input
                type="number"
                min="0"
                value={priceDraft.minPrice}
                onChange={(event) => setPriceDraft({ ...priceDraft, minPrice: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Max</span>
              <input
                type="number"
                min="0"
                value={priceDraft.maxPrice}
                onChange={(event) => setPriceDraft({ ...priceDraft, maxPrice: event.target.value })}
              />
            </label>
          </div>
          <button type="submit" className="linklike">OK</button>
        </form>
        {(query.minPrice || query.maxPrice || query.q) && (
          <button
            type="button"
            className="linklike"
            onClick={() => setParams(new URLSearchParams())}
          >
            Clear all
          </button>
        )}
      </aside>

      <section>
        <div className="brand-toolbar">
          <strong>{pagination.total ?? products.length} Products found</strong>
          <div className="brand-toolbar-controls">
            <label className="field inline">
              <span>Sort By</span>
              <select value={sort} onChange={(event) => update("sort", event.target.value)}>
                {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="field inline">
              <span>Show</span>
              <select value={String(limit)} onChange={(event) => update("show", event.target.value)}>
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
        </div>

        <ErrorNote error={error} />
        {loading ? <Spinner /> : products.length === 0 ? (
          <EmptyState
            title={`No ${brand.name} products matched`}
            hint="Try removing the price filter or browsing all brands."
            action={<Link className="button primary" href="/products">All products</Link>}
          />
        ) : (
          <div className="product-list">
            {products.map((product: any) => <ProductListRow key={product.id} product={product} />)}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <nav className="pagination" aria-label="Brand catalogue pages">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => update("page", String(page - 1))}
            >
              Prev
            </button>
            {Array.from({ length: Math.min(pagination.totalPages, 10) }, (_, index) => index + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={pageNumber === pagination.page ? "active" : ""}
                onClick={() => update("page", String(pageNumber))}
              >
                {pageNumber}
              </button>
            ))}
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => update("page", String(page + 1))}
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </main>
  );
}
