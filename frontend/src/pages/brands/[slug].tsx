import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api } from "../../lib/api";
import { useQueryParams } from "../../lib/useQueryParams";
import { ProductListRow, ErrorNote, Spinner, EmptyState } from "../../components/ui";
import Seo from "../../components/Seo";
import SmartImage from "../../components/SmartImage";
import { brandArt } from "../../lib/images";

const SORTS = [
  ["relevance", "Position"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["newest", "Newest"],
];
// The search API accepts page sizes 12, 24 and 48 only.
const PAGE_SIZES = [12, 24, 48];

export default function Brand() {
  const router = useRouter();
  const slug = typeof router.query.slug === "string" ? router.query.slug : "";
  const { params, setParams } = useQueryParams();
  const [brand, setBrand] = useState<any>(null);
  const [notFound, setNotFound] = useState(false);
  const [brandLoading, setBrandLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [priceDraft, setPriceDraft] = useState({ minPrice: "", maxPrice: "" });

  const page = Number(params.get("page") ?? 1);
  const sort = params.get("sort") ?? "relevance";
  const rawLimit = Number(params.get("show") ?? 24);
  const limit = PAGE_SIZES.includes(rawLimit) ? rawLimit : 24;
  const query = {
    q: params.get("q") ?? "",
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
    condition: params.get("condition") ?? "",
    availability: params.get("availability") ?? "",
  };

  useEffect(() => {
    if (!router.isReady || !slug) return;
    // Ignore a lookup that resolves after the slug changed, so a late response
    // (or rejection) for brand A cannot overwrite brand B's state.
    let cancelled = false;
    setBrand(null);
    setNotFound(false);
    setBrandLoading(true);
    api(`/api/brands/${encodeURIComponent(slug)}`)
      .then((body: any) => {
        if (cancelled) return;
        if (body?.data) setBrand(body.data);
        else setNotFound(true);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setBrandLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, router.isReady]);

  useEffect(() => {
    if (!brand) return;
    // Ignore the response if the filters changed while it was in flight.
    let cancelled = false;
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
      .then((body: any) => {
        if (!cancelled) setData(body);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brand?.id, slug, params, router.isReady]);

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

  if (!router.isReady || brandLoading) return <main className="container section"><Spinner /></main>;

  if (notFound || !brand) {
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

  const products = data?.data ?? [];
  const pagination = data?.pagination ?? { total: 0, page: 1, totalPages: 1 };

  return (
    <main className="container section catalog">
      <Seo
        title={`${brand.name} Products`}
        description={brand.description ?? `Buy genuine ${brand.name} products at Digimart — ${brand.productCount ?? ""} items in stock with nationwide delivery across Nigeria.`}
        path={`/brands/${brand.slug ?? brand.name.toLowerCase()}`}
        image={brand.logoUrl}
      />
      <nav className="brand-crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <Link href="/brands">Brands</Link>
        <span>/</span>
        <strong>{brand.name}</strong>
      </nav>

      <header className="brand-hero">
        <div className="brand-hero-main">
          <div className="brand-hero-head">
            {(brand.logoUrl || brandArt(brand.slug)) && (
              <SmartImage
                className="brand-hero-logo"
                src={brand.logoUrl || brandArt(brand.slug)}
                fallbackSrc={brandArt(brand.slug)}
                alt={brand.name}
              />
            )}
            <h1>{brand.name}</h1>
          </div>
          {brand.description && <p className="brand-intro">{brand.description}</p>}
          <p className="muted">{pagination.total ?? products.length} products from {brand.name}</p>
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

      <button
        type="button"
        className={showFilters ? "filters-toggle open" : "filters-toggle"}
        aria-expanded={showFilters}
        onClick={() => setShowFilters(!showFilters)}
      >
        Filters
      </button>
      <aside className={showFilters ? "filters open" : "filters brand-side"}>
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
        <label className="field">
          <span>Condition</span>
          <select value={query.condition} onChange={(event) => update("condition", event.target.value)}>
            <option value="">Any</option>
            <option value="NEW">New</option>
            <option value="REFURBISHED">Refurbished</option>
            <option value="USED">Used</option>
          </select>
        </label>
        <label className="field">
          <span>Availability</span>
          <select value={query.availability} onChange={(event) => update("availability", event.target.value)}>
            <option value="">Any</option>
            <option value="in_stock">In stock</option>
            <option value="out_of_stock">Out of stock</option>
          </select>
        </label>
        {(query.minPrice || query.maxPrice || query.q || query.condition || query.availability) && (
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
            hint="Try removing filters or browsing all brands."
            action={<Link className="button primary" href="/brands">All brands</Link>}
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
