import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { useQueryParams } from "../../lib/useQueryParams";
import { ProductListRow, ErrorNote, Spinner, EmptyState } from "../../components/ui";

const SORTS = [
  ["relevance", "Position"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["newest", "Newest"],
];

const PAGE_SIZES = ["12", "24", "48"];

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={open ? "acc-chevron open" : "acc-chevron"}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export default function Products() {
  const { params, setParams } = useQueryParams();
  const [data, setData] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [inStockCount, setInStockCount] = useState<number | null>(null);
  const [shopOpen, setShopOpen] = useState(true);
  const [openSections, setOpenSections] = useState({ price: true, stock: true, brand: true, category: true });
  const [draft, setDraft] = useState({ minPrice: "", maxPrice: "" });

  const query = {
    q: params.get("q") ?? "",
    categoryId: params.get("categoryId") ?? "",
    brand: params.get("brand") ?? "",
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
    availability: params.get("availability") ?? "",
    sort: params.get("sort") ?? "relevance",
    limit: params.get("limit") ?? "12",
    page: Number(params.get("page") ?? 1),
  };

  useEffect(() => {
    api("/api/categories")
      .then((body: any) => setCategories(body?.data ?? []))
      .catch(() => undefined);
    api("/api/manufacturers")
      .then((body: any) =>
        setBrands(
          (body?.data ?? [])
            .map((manufacturer: any) => manufacturer.name)
            .sort((a: string, b: string) => a.localeCompare(b)),
        ),
      )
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
    api(`/api/products/search?${search}`)
      .then((body: any) => setData(body))
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  // Count of in-stock products matching the other active filters, for the
  // "Yes (N)" checkbox in the availability section.
  useEffect(() => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === "availability" || key === "page" || key === "limit" || key === "sort") continue;
      if (value !== "" && value != null) search.set(key, String(value));
    }
    search.set("availability", "in_stock");
    search.set("limit", "1");
    api(`/api/products/search?${search}`)
      .then((body: any) => setInStockCount(body?.pagination?.total ?? 0))
      .catch(() => setInStockCount(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  useEffect(() => {
    setDraft({
      minPrice: params.get("minPrice") ?? "",
      maxPrice: params.get("maxPrice") ?? "",
    });
  }, [params]);

  const applyDraft = (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    const next = new URLSearchParams(params);
    if (draft.minPrice) next.set("minPrice", draft.minPrice);
    else next.delete("minPrice");
    if (draft.maxPrice) next.set("maxPrice", draft.maxPrice);
    else next.delete("maxPrice");
    next.delete("page");
    setParams(next);
  };

  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((sections) => ({ ...sections, [key]: !sections[key] }));

  const products = data?.data ?? [];
  const pagination = data?.pagination ?? { total: 0, page: 1, totalPages: 1 };
  const categoryName = (id: string) =>
    categories.find((category) => category.id === id)?.name ?? id;
  const activeFilters = [
    query.categoryId && { key: "categoryId", label: `Category: ${categoryName(query.categoryId)}` },
    query.brand && { key: "brand", label: `Brand: ${query.brand}` },
    (query.minPrice || query.maxPrice) && {
      key: "price",
      label: `Price: ₦${query.minPrice || "0"} – ₦${query.maxPrice || "∞"}`,
    },
    query.availability === "in_stock" && { key: "availability", label: "In stock" },
    query.availability === "out_of_stock" && { key: "availability", label: "Out of stock" },
  ].filter(Boolean) as { key: string; label: string }[];
  const filtersActive = activeFilters.length > 0;

  const removeFilter = (key: string) => {
    const next = new URLSearchParams(params);
    if (key === "price") {
      next.delete("minPrice");
      next.delete("maxPrice");
    } else {
      next.delete(key);
    }
    next.delete("page");
    setParams(next);
  };

  return (
    <main className="container section catalog">
      <div className="catalog-head">
        <div>
          <span className="eyebrow">Catalogue</span>
          <h1>{query.q ? `Results for “${query.q}”` : "All products"}</h1>
        </div>
        <small>{pagination.total ?? products.length} products</small>
      </div>

      <aside className="filters shopby">
        <button type="button" className="shopby-head" onClick={() => setShopOpen(!shopOpen)} aria-expanded={shopOpen}>
          <strong>SHOP BY</strong>
          <Chevron open={shopOpen} />
        </button>
        {shopOpen && (
          <div className="shopby-body">
            <section className="acc-section">
              <button type="button" className="acc-head" onClick={() => toggleSection("price")} aria-expanded={openSections.price}>
                PRICE
                <Chevron open={openSections.price} />
              </button>
              {openSections.price && (
                <form className="acc-body price-box" onSubmit={applyDraft}>
                  <div className="price-inputs">
                    <span className="currency">₦</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={draft.minPrice}
                      onChange={(event) => setDraft({ ...draft, minPrice: event.target.value })}
                      aria-label="Minimum price"
                    />
                    <span className="price-dash">–</span>
                    <span className="currency">₦</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="Max"
                      value={draft.maxPrice}
                      onChange={(event) => setDraft({ ...draft, maxPrice: event.target.value })}
                      aria-label="Maximum price"
                    />
                  </div>
                  <div className="price-foot">
                    <small>{pagination.total ?? 0} products</small>
                    <button type="submit" className="price-ok">Ok</button>
                  </div>
                </form>
              )}
            </section>

            <section className="acc-section">
              <button type="button" className="acc-head" onClick={() => toggleSection("stock")} aria-expanded={openSections.stock}>
                IN STOCK
                <Chevron open={openSections.stock} />
              </button>
              {openSections.stock && (
                <div className="acc-body">
                  <label className="acc-check">
                    <input
                      type="checkbox"
                      checked={query.availability === "in_stock"}
                      onChange={(event) => update("availability", event.target.checked ? "in_stock" : "")}
                    />
                    Yes{inStockCount != null ? ` (${inStockCount})` : ""}
                  </label>
                </div>
              )}
            </section>

            <section className="acc-section">
              <button type="button" className="acc-head" onClick={() => toggleSection("brand")} aria-expanded={openSections.brand}>
                BRAND
                <Chevron open={openSections.brand} />
              </button>
              {openSections.brand && (
                <div className="acc-body brand-list">
                  {brands.map((brand) => (
                    <label className="acc-check" key={brand}>
                      <input
                        type="checkbox"
                        checked={query.brand === brand}
                        onChange={(event) => update("brand", event.target.checked ? brand : "")}
                      />
                      {brand}
                    </label>
                  ))}
                  {brands.length === 0 && <small className="muted">Loading brands…</small>}
                </div>
              )}
            </section>

            <section className="acc-section">
              <button type="button" className="acc-head" onClick={() => toggleSection("category")} aria-expanded={openSections.category}>
                CATEGORY
                <Chevron open={openSections.category} />
              </button>
              {openSections.category && (
                <div className="acc-body">
                  {categories.map((category) => (
                    <label className="acc-check" key={category.id}>
                      <input
                        type="checkbox"
                        checked={query.categoryId === category.id}
                        onChange={(event) => update("categoryId", event.target.checked ? category.id : "")}
                      />
                      {category.name}
                    </label>
                  ))}
                  {categories.length === 0 && <small className="muted">Loading categories…</small>}
                </div>
              )}
            </section>
          </div>
        )}
      </aside>

      <section>
        {filtersActive && (
          <div className="filter-chips" aria-label="Active filters">
            {activeFilters.map((filter) => (
              <button
                key={filter.key}
                type="button"
                className="filter-chip"
                onClick={() => removeFilter(filter.key)}
                aria-label={`Remove filter ${filter.label}`}
              >
                {filter.label}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <line x1="5" y1="5" x2="19" y2="19" />
                  <line x1="19" y1="5" x2="5" y2="19" />
                </svg>
              </button>
            ))}
            <button type="button" className="linklike" onClick={() => setParams(new URLSearchParams(
              query.q ? { q: query.q } : {},
            ))}>
              Clear all
            </button>
          </div>
        )}

        <div className="catalog-toolbar">
          <span className="found-count">{loading ? "…" : pagination.total ?? products.length} Products found</span>
          <label className="toolbar-field">
            <span>SORT BY:</span>
            <select value={query.sort} onChange={(event) => update("sort", event.target.value)}>
              {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="toolbar-field">
            <span>SHOW:</span>
            <select value={query.limit} onChange={(event) => update("limit", event.target.value)}>
              {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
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
          <div className="product-list">
            {products.map((product: any) => <ProductListRow key={product.id} product={product} />)}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <nav className="pagination" aria-label="Catalogue pages">
            {pagination.page > 1 && (
              <button type="button" onClick={() => update("page", String(pagination.page - 1))} aria-label="Previous page">
                &lt;
              </button>
            )}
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
            {pagination.page < pagination.totalPages && (
              <button type="button" onClick={() => update("page", String(pagination.page + 1))} aria-label="Next page">
                &gt;
              </button>
            )}
          </nav>
        )}
        <p className="muted center">
          Need volume pricing? <Link href="/quote">Request a quotation</Link>
        </p>
      </section>
    </main>
  );
}
