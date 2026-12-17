import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { useQueryParams } from "../../lib/useQueryParams";
import { ProductListRow, ErrorNote, EmptyState, SkeletonRow } from "../../components/ui";
import CatalogFilters, { filterChipLabels, type Facets } from "../../components/CatalogFilters";
import Seo from "../../components/Seo";

const SORTS = [
  ["relevance", "Relevance"],
  ["newest", "Newest"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["name_asc", "Name A to Z"],
];

const PAGE_SIZES = ["12", "24", "48"];
// Legacy ?show= values map onto the whitelisted page sizes.
const LEGACY_PAGE_SIZES: Record<string, string> = { "8": "12", "10": "12", "20": "24", "40": "48", "60": "48" };
// Normalize any URL pageSize to a supported size before using it as a render
// count or sending it to the API (so ?pageSize=1000000 or Infinity is safe).
function normalizePageSize(raw: string): string {
  return LEGACY_PAGE_SIZES[raw] ?? (PAGE_SIZES.includes(raw) ? raw : "24");
}

export default function Products() {
  const { params, setParams } = useQueryParams();
  const [data, setData] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [previous, setPrevious] = useState<any[]>([]);
  const [openSections, setOpenSections] = useState({ category: true });
  // Sub-category ids the user has expanded in the Category filter. Collapsed by
  // default so the filter shows only main categories until asked.
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);

  const query = {
    q: params.get("q") ?? "",
    categoryId: params.get("categoryId") ?? "",
    brand: params.get("brand") ?? "",
    condition: params.get("condition") ?? "",
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
    availability: params.get("availability") ?? "",
    tag: params.get("tag") ?? "",
    sort: params.get("sort") ?? "",
    pageSize: normalizePageSize(params.get("pageSize") ?? params.get("limit") ?? "24"),
    page: Number(params.get("page") ?? 1),
  };
  const sort = query.sort || (query.q ? "relevance" : "newest");

  // Brand and category filters accept comma-separated values so several can
  // be selected at once (OR within a group, AND across groups).
  const selectedBrands = query.brand ? query.brand.split(",").filter(Boolean) : [];
  const selectedConditions = query.condition ? query.condition.split(",").filter(Boolean) : [];
  const selectedTags = query.tag ? query.tag.split(",").filter(Boolean) : [];
  const selectedCategoryIds = query.categoryId ? query.categoryId.split(",").filter(Boolean) : [];

  useEffect(() => {
    api("/api/categories")
      .then((body: any) => setCategories(body?.data ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    // Ignore the response if the filters changed while it was in flight,
    // otherwise a slow unfiltered fetch can overwrite newer filtered results.
    let cancelled = false;
    setLoading(true);
    setError("");
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== "" && !(key === "page" && value === 1) && value != null && key !== "pageSize") {
        search.set(key, String(value));
      }
    }
    search.set("pageSize", String(query.pageSize));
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
  }, [params]);

  const products = data?.data ?? data?.products ?? [];
  useEffect(() => {
    if (!loading && products.length > 0) setPrevious(products);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const facets: Facets | null = data?.facets ?? null;
  const total = data?.total ?? data?.pagination?.total ?? 0;
  const totalPages = data?.pagination?.totalPages ?? Math.ceil(total / Number(query.pageSize));
  const paginationPage = data?.page ?? query.page;

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  useEffect(() => {
    setOpenSections((sections) => ({ ...sections, category: window.innerWidth > 900 }));
  }, []);

  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((sections) => ({ ...sections, [key]: !sections[key] }));

  const categoryName = (id: string) =>
    categories.find((category) => category.id === id)?.name ?? id;
  // Only main categories that have products (directly or in their
  // subcategories), plus any currently selected, are shown so empty or
  // placeholder categories don't clutter the filter.
  const subtreeProductCount = (category: any) => {
    let count = Number(category.productCount ?? 0);
    for (const child of categories) {
      if (child.parentId === category.id) count += Number(child.productCount ?? 0);
    }
    return count;
  };
  const topCategories = categories
    .filter((category) => !category.parentId)
    .filter((category) => (category.name ?? "").toLowerCase() !== "uncategorised")
    .filter((category) => {
      const hasProducts = subtreeProductCount(category) > 0;
      const hasSelectedChild = selectedCategoryIds.some((id) => {
        const entry = categories.find((c) => c.id === id);
        return entry && (entry.id === category.id || entry.parentId === category.id);
      });
      const isSelected = selectedCategoryIds.includes(category.id);
      return hasProducts || isSelected || hasSelectedChild;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const childCategories = (parentId: string) =>
    categories
      .filter((category) => category.parentId === parentId)
      .filter((category) => Number(category.productCount ?? 0) > 0 || selectedCategoryIds.includes(category.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  const toggleExpandedCategory = (id: string) =>
    setExpandedCategories((current) => {
      const next = current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id];
      // Keep children of an expanded main category in sync when a child is selected.
      return next;
    });

  // Main brands for the quick-filter chips: the most common brand names in the
  // current facet results (falling back to the selected brands).
  const mainBrands = (facets?.brands ?? [])
    .filter((brand) => brand.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((brand) => brand.name);

  const inStockOnly = query.availability === "in_stock";
  const activeChips = [
    ...selectedCategoryIds.map((id) => ({ key: `categoryId:${id}`, label: `Category: ${categoryName(id)}` })),
    ...filterChipLabels({
      selectedBrands,
      selectedConditions,
      selectedTags,
      inStockOnly,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
    }),
  ];
  const filtersActive = activeChips.length > 0 || Boolean(query.q);

  const removeFilter = (key: string) => {
    const next = new URLSearchParams(params);
    if (key.startsWith("brand:")) {
      const remaining = selectedBrands.filter((brand) => brand !== key.slice(6));
      if (remaining.length) next.set("brand", remaining.join(","));
      else next.delete("brand");
    } else if (key.startsWith("condition:")) {
      const remaining = selectedConditions.filter((entry) => entry !== key.slice(10));
      if (remaining.length) next.set("condition", remaining.join(","));
      else next.delete("condition");
    } else if (key.startsWith("categoryId:")) {
      const remaining = selectedCategoryIds.filter((id) => id !== key.slice(11));
      if (remaining.length) next.set("categoryId", remaining.join(","));
      else next.delete("categoryId");
    } else if (key.startsWith("tag:")) {
      const remaining = selectedTags.filter((entry) => entry !== key.slice(4));
      if (remaining.length) next.set("tag", remaining.join(","));
      else next.delete("tag");
    } else if (key === "price") {
      next.delete("minPrice");
      next.delete("maxPrice");
    } else {
      next.delete(key);
    }
    next.delete("page");
    setParams(next);
  };

  const clearAll = () => setParams(new URLSearchParams(query.q ? { q: query.q } : {}));

  // Commit both price bounds in a single URL update so the second bound cannot
  // restore the previous minPrice from a stale snapshot; page is cleared too.
  const updatePrice = (next: { minPrice: string; maxPrice: string }) => {
    const search = new URLSearchParams(params);
    if (next.minPrice) search.set("minPrice", next.minPrice);
    else search.delete("minPrice");
    if (next.maxPrice) search.set("maxPrice", next.maxPrice);
    else search.delete("maxPrice");
    search.delete("page");
    setParams(search);
  };

  const pageSize = Number(query.pageSize) || 24;
  const showingFrom = total === 0 ? 0 : (paginationPage - 1) * pageSize + 1;
  const showingTo = Math.min(paginationPage * pageSize, total);

  const categorySection = (
    <section className="acc-section">
      <button
        type="button"
        className="acc-head"
        onClick={() => toggleSection("category")}
        aria-expanded={openSections.category}
      >
        CATEGORY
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
          className={openSections.category ? "acc-chevron open" : "acc-chevron"}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {openSections.category && (
        <div className="acc-body category-list">
          {topCategories.map((top) => {
            const children = childCategories(top.id);
            const expanded = expandedCategories.includes(top.id);
            const hasSelectedChild = children.some((child) => selectedCategoryIds.includes(child.id));
            return (
              <div className="cat-group" key={top.id}>
                <div className="cat-row">
                  <label className="acc-check cat-top">
                    <input
                      type="checkbox"
                      checked={selectedCategoryIds.includes(top.id)}
                      onChange={() => {
                        const next = selectedCategoryIds.includes(top.id)
                          ? selectedCategoryIds.filter((id) => id !== top.id)
                          : [...selectedCategoryIds, top.id];
                        update("categoryId", next.join(","));
                      }}
                    />
                    {top.name}
                  </label>
                  {children.length > 0 && (
                    <button
                      type="button"
                      className={expanded || hasSelectedChild ? "cat-toggle open" : "cat-toggle"}
                      aria-expanded={expanded || hasSelectedChild}
                      aria-label={`Show subcategories of ${top.name}`}
                      onClick={() => toggleExpandedCategory(top.id)}
                    >
                      {children.length}
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                  )}
                </div>
                {(expanded || hasSelectedChild) &&
                  children.map((child) => (
                    <label className="acc-check cat-child" key={child.id}>
                      <input
                        type="checkbox"
                        checked={selectedCategoryIds.includes(child.id)}
                        onChange={() => {
                          const next = selectedCategoryIds.includes(child.id)
                            ? selectedCategoryIds.filter((id) => id !== child.id)
                            : [...selectedCategoryIds, child.id];
                          update("categoryId", next.join(","));
                        }}
                      />
                      {child.name}
                    </label>
                  ))}
              </div>
            );
          })}
          {categories.length === 0 && <small className="muted">Loading categories…</small>}
        </div>
      )}
    </section>
  );

  return (
    <main className="container section catalog">
      <Seo
        title={query.q ? `Search: ${query.q}` : "All Products"}
        description="Browse the full Digimart catalogue — networking, security, servers, storage and accessories with live stock and B2B pricing."
        path="/products"
        noIndex={filtersActive}
      />
      <div className="catalog-head">
        <div>
          <span className="eyebrow">Catalogue</span>
          <h1>{query.q ? `Results for “${query.q}”` : "All products"}</h1>
        </div>
        <small>{total.toLocaleString("en-NG")} products</small>
      </div>

      <CatalogFilters
        facets={facets}
        selectedBrands={selectedBrands}
        selectedConditions={selectedConditions}
        selectedTags={selectedTags}
        inStockOnly={inStockOnly}
        minPrice={query.minPrice}
        maxPrice={query.maxPrice}
        onChange={update}
        onPriceRangeChange={updatePrice}
        mainBrands={mainBrands}
        onClearAll={clearAll}
        activeCount={activeChips.length}
        totalResults={total}
      >
        {categorySection}
      </CatalogFilters>

      <section>
        {activeChips.length > 0 && (
          <div className="filter-chips" aria-label="Active filters">
            {activeChips.map((filter) => (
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
            <button type="button" className="linklike" onClick={clearAll}>
              Clear all
            </button>
          </div>
        )}

        <div className="catalog-toolbar">
          <span className="found-count" aria-live="polite">
            {total > 0
              ? `Showing ${showingFrom.toLocaleString("en-NG")}–${showingTo.toLocaleString("en-NG")} of ${total.toLocaleString("en-NG")} products`
              : loading
                ? "Loading products…"
                : "No products"}
          </span>
          <label className="toolbar-field">
            <span>SORT BY:</span>
            <select value={sort} onChange={(event) => update("sort", event.target.value)}>
              {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="toolbar-field">
            <span>SHOW:</span>
            <select value={String(pageSize)} onChange={(event) => update("pageSize", event.target.value)}>
              {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </div>

        <ErrorNote error={error} />
        {loading && products.length === 0 && previous.length === 0 ? (
          <div className="product-list">
            {Array.from({ length: pageSize }, (_, index) => <SkeletonRow key={index} />)}
          </div>
        ) : loading && (products.length > 0 || previous.length > 0) ? (
          <div className="product-list dimmed">
            {(products.length > 0 ? products : previous).map((product: any) => (
              <ProductListRow key={product.id} product={product} />
            ))}
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            title="No products match your filters"
            hint="Try removing some filters or searching a different term."
            action={
              <div className="empty-links">
                <button type="button" className="linklike" onClick={clearAll}>Clear all filters</button>
                <Link href="/categories/routers">Routers</Link>
                <Link href="/categories/switches">Switches</Link>
                <Link href="/categories/firewalls">Firewalls</Link>
              </div>
            }
          />
        ) : (
          <div className="product-list">
            {products.map((product: any) => <ProductListRow key={product.id} product={product} />)}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="pagination" aria-label="Catalogue pages">
            {paginationPage > 1 && (
              <button type="button" onClick={() => update("page", String(paginationPage - 1))} aria-label="Previous page">
                &lt;
              </button>
            )}
            {Array.from({ length: Math.min(totalPages, 10) }, (_, index) => index + 1).map((page) => (
              <button
                key={page}
                type="button"
                className={page === paginationPage ? "active" : ""}
                onClick={() => update("page", String(page))}
              >
                {page}
              </button>
            ))}
            {paginationPage < totalPages && (
              <button type="button" onClick={() => update("page", String(paginationPage + 1))} aria-label="Next page">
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
