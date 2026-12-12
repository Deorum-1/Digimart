import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { ProductCard, ErrorNote, Spinner, EmptyState } from "../components/ui.jsx";

const SORTS = [
  ["relevance", "Most relevant"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["newest", "Newest"],
];

export default function Products() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const query = {
    q: params.get("q") ?? "",
    categoryId: params.get("categoryId") ?? "",
    brand: params.get("brand") ?? "",
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
    availability: params.get("availability") ?? "",
    sort: params.get("sort") ?? "relevance",
    page: Number(params.get("page") ?? 1),
  };

  useEffect(() => {
    api("/api/categories")
      .then((body) => setCategories(body?.data ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    setError("");
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== "" && !(key === "page" && value === 1) && value != null) {
        search.set(key, String(value));
      }
    }
    search.set("limit", "12");
    api(`/api/products/search?${search}`)
      .then((body) => setData(body))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  const products = data?.data ?? [];
  const pagination = data?.pagination ?? { total: 0, page: 1, totalPages: 1 };
  const filtersActive = useMemo(
    () => ["categoryId", "brand", "minPrice", "maxPrice", "availability"].some((key) => params.get(key)),
    [params],
  );

  return (
    <main className="container section catalog">
      <div className="catalog-head">
        <div>
          <span className="eyebrow">Catalogue</span>
          <h1>{query.q ? `Results for “${query.q}”` : "All products"}</h1>
        </div>
        <small>{pagination.total ?? products.length} products</small>
      </div>

      <button type="button" className="filters-toggle" onClick={() => setShowFilters(!showFilters)}>
        {showFilters ? "Hide filters" : "Show filters"}
      </button>
      <aside className={showFilters ? "filters open" : "filters"}>
          <h3>Filters</h3>
          <label className="field">
            <span>Category</span>
            <select value={query.categoryId} onChange={(event) => update("categoryId", event.target.value)}>
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Brand</span>
            <input value={query.brand} onChange={(event) => update("brand", event.target.value)} placeholder="e.g. Cisco" />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Min ₦</span>
              <input type="number" min="0" value={query.minPrice} onChange={(event) => update("minPrice", event.target.value)} />
            </label>
            <label className="field">
              <span>Max ₦</span>
              <input type="number" min="0" value={query.maxPrice} onChange={(event) => update("maxPrice", event.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>Availability</span>
            <select value={query.availability} onChange={(event) => update("availability", event.target.value)}>
              <option value="">Any</option>
              <option value="in_stock">In stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
          </label>
          {filtersActive && (
            <button type="button" className="linklike" onClick={() => setParams(new URLSearchParams(
              query.q ? { q: query.q } : {},
            ))}>
              Clear all filters
            </button>
          )}
        </aside>

        <section>
          <div className="toolbar">
            <label className="field inline">
              <span>Sort</span>
              <select value={query.sort} onChange={(event) => update("sort", event.target.value)}>
                {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>

          <ErrorNote error={error} />
          {loading ? <Spinner /> : products.length === 0 ? (
            <EmptyState
              title="No products matched"
              hint="Try removing some filters or searching a different term."
            />
          ) : (
            <div className="product-grid">
              {products.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          )}

          {pagination.totalPages > 1 && (
            <nav className="pagination" aria-label="Catalogue pages">
              {Array.from({ length: Math.min(pagination.totalPages, 10) }, (_, index) => index + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  className={page === pagination.page ? "active" : ""}
                  onClick={() => update("page", String(page))}
                >
                  {page}
                </button>
              ))}
            </nav>
          )}
          <p className="muted center">
            Need volume pricing? <Link to="/quote">Request a quotation</Link>
          </p>
        </section>
    </main>
  );
}
