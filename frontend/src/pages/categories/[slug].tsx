import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api, serverGet, setPublicPageCache } from "@/lib/api";
import { ProductListRow, ProductCard, ErrorNote, EmptyState, SkeletonCard, SkeletonRow } from "@/components/ui";
import CatalogFilters, { filterChipLabels, type Facets } from "@/components/CatalogFilters";
import Seo from "@/components/Seo";
import SmartImage from "@/components/SmartImage";
import { categoryArt } from "@/lib/images";

const SORTS = [
  ["newest", "Newest"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["name_asc", "Name A to Z"],
];
const PAGE_SIZES = ["12", "24", "48"];
// Legacy ?show= values map onto the whitelisted page sizes.
const LEGACY_PAGE_SIZES: Record<string, string> = { "10": "12", "20": "24", "40": "48", "60": "48" };

export default function Category({ initialCategories, initialData }: { initialCategories?: any; initialData?: any }) {
  const router = useRouter();
  const slug = typeof router.query.slug === "string" ? router.query.slug : "";
  const [categories, setCategories] = useState<any>(initialCategories ?? null);
  const [data, setData] = useState<any>(initialData ?? null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [previous, setPrevious] = useState<any[]>([]);

  const page = Number(router.query.page ?? 1);
  const sort = (router.query.sort as string) || "newest";
  // An explicit pageSize wins over the legacy ?show= value so the Show control
  // can always change the page size on a URL that arrived with ?show=.
  const rawShow = (router.query.pageSize as string) ?? (router.query.show as string) ?? "24";
  const pageSize = LEGACY_PAGE_SIZES[rawShow] ?? (PAGE_SIZES.includes(rawShow) ? rawShow : "24");
  const filters = {
    brand: (router.query.brand as string) ?? "",
    condition: (router.query.condition as string) ?? "",
    minPrice: (router.query.minPrice as string) ?? "",
    maxPrice: (router.query.maxPrice as string) ?? "",
    availability: (router.query.availability as string) ?? "",
    tag: (router.query.tag as string) ?? "",
  };

  // Identifies the current listing request, so the SSR-provided data is not
  // re-fetched (and re-rendered) after hydration.
  const queryKey = [slug, filters.brand, filters.condition, filters.minPrice, filters.maxPrice, filters.availability, filters.tag, sort, page, pageSize].join("|");
  const [fetchedKey, setFetchedKey] = useState<string>(initialData ? `ssr:${queryKey}` : "");
  const [loading, setLoading] = useState(!initialData);

  useEffect(() => {
    if (!router.isReady || initialCategories) return;
    api("/api/categories")
      .then((body: any) => setCategories(body?.data ?? []))
      .catch((err: any) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  useEffect(() => {
    if (!router.isReady || !slug) return;
    if (fetchedKey === `ssr:${queryKey}` || fetchedKey === queryKey) {
      // Reusing already-displayed data for this query: a cancelled in-flight
      // request cannot clear loading, so clear it here.
      setLoading(false);
      return;
    }
    // Ignore the response if the filters changed while it was in flight.
    let cancelled = false;
    setLoading(true);
    setError("");
    const search = new URLSearchParams();
    search.set("categorySlug", slug);
    for (const [key, value] of Object.entries(filters)) {
      if (value) search.set(key, value);
    }
    search.set("sort", sort);
    search.set("page", String(page));
    search.set("pageSize", pageSize);
    api(`/api/products/search?${search}`)
      .then((body: any) => {
        if (!cancelled) setData(body);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setFetchedKey(queryKey);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, router.isReady, router.query]);

  const products = data?.data ?? data?.products ?? [];
  useEffect(() => {
    if (!loading && products.length > 0) setPrevious(products);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const category = useMemo(
    () => categories?.find((entry: any) => entry.slug === slug || entry.id === slug) ?? null,
    [categories, slug],
  );
  const children = useMemo(
    () => (category && categories ? categories.filter((entry: any) => entry.parentId === category.id) : []),
    [categories, category],
  );
  const parent = useMemo(
    () => (category && categories ? categories.find((entry: any) => entry.id === category.parentId) ?? null : null),
    [categories, category],
  );

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(router.query as any);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "pageSize") next.delete("show");
    if (key !== "page") next.delete("page");
    // slug stays in the query: pathname is the route pattern, so Next needs
    // it to interpolate the href.
    router.push({ pathname: router.pathname, query: Object.fromEntries(next) }, undefined, { shallow: true });
  };

  // Commit both price bounds in one navigation so neither bound overwrites the
  // other's stale snapshot; unrelated filters stay and page is cleared.
  const updatePrice = (bounds: { minPrice: string; maxPrice: string }) => {
    const next = new URLSearchParams(router.query as any);
    if (bounds.minPrice) next.set("minPrice", bounds.minPrice);
    else next.delete("minPrice");
    if (bounds.maxPrice) next.set("maxPrice", bounds.maxPrice);
    else next.delete("maxPrice");
    next.delete("page");
    router.push({ pathname: router.pathname, query: Object.fromEntries(next) }, undefined, { shallow: true });
  };

  if (!router.isReady) return <main className="container section"><Spinner /></main>;

  if (error && !category) {
    return (
      <main className="container section">
        <ErrorNote error={error} />
        <p className="muted center">
          <Link className="linklike" href="/products">Browse all products instead</Link>
        </p>
      </main>
    );
  }
  if (!categories || !category) {
    return <main className="container section"><Spinner /></main>;
  }

  const facets: Facets | null = data?.facets ?? null;
  const total = data?.total ?? data?.pagination?.total ?? 0;
  const totalPages = data?.pagination?.totalPages ?? Math.ceil(total / Number(pageSize));
  const paginationPage = data?.page ?? page;

  const selectedBrands = filters.brand ? filters.brand.split(",").filter(Boolean) : [];
  const selectedConditions = filters.condition ? filters.condition.split(",").filter(Boolean) : [];
  const selectedTags = filters.tag ? filters.tag.split(",").filter(Boolean) : [];
  const inStockOnly = filters.availability === "in_stock";

  // Main brands for the quick-filter chips: most common in current results.
  const mainBrands = (facets?.brands ?? [])
    .filter((brand) => brand.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((brand) => brand.name);

  const activeChips = [
    ...filterChipLabels({
      selectedBrands,
      selectedConditions,
      selectedTags,
      inStockOnly,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
    }),
  ];

  const removeChip = (key: string) => {
    if (key === "price") {
      const next = new URLSearchParams(router.query as any);
      next.delete("minPrice");
      next.delete("maxPrice");
      next.delete("page");
      router.push({ pathname: router.pathname, query: Object.fromEntries(next) }, undefined, { shallow: true });
      return;
    }
    if (key.startsWith("brand:")) {
      const remaining = selectedBrands.filter((brand) => brand !== key.slice(6));
      update("brand", remaining.join(","));
      return;
    }
    if (key.startsWith("condition:")) {
      const remaining = selectedConditions.filter((entry) => entry !== key.slice(10));
      update("condition", remaining.join(","));
      return;
    }
    if (key.startsWith("tag:")) {
      const remaining = selectedTags.filter((entry) => entry !== key.slice(4));
      update("tag", remaining.join(","));
      return;
    }
    update(key.split(":")[0], "");
  };

  const clearAll = () =>
    router.push({ pathname: router.pathname, query: { slug } }, undefined, { shallow: true });

  const size = Number(pageSize) || 24;
  const showingFrom = total === 0 ? 0 : (paginationPage - 1) * size + 1;
  const showingTo = Math.min(paginationPage * size, total);
  const showResults = products.length > 0 ? products : previous;

  return (
    <main>
      <Seo
        title={category.name}
        description={category.description ?? `Shop ${category.name} at Digimart — genuine products from verified brands with nationwide delivery and B2B pricing.`}
        path={`/categories/${category.slug}`}
        image={category.imageUrl}
        noIndex={activeChips.length > 0}
      />
      <section className="category-hero">
        <div className="container">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            {parent ? (
              <>
                <Link href={`/categories/${parent.slug}`}>{parent.name}</Link>
                <span>/</span>
              </>
            ) : null}
            <strong>{category.name}</strong>
          </nav>
          <div className="category-hero-body">
            <div>
              <h1>{category.name}</h1>
              {category.description && <p>{category.description}</p>}
              <div className="category-hero-actions">
                <Link className="button ghost" href="/quote">Request a quote</Link>
              </div>
            </div>
            {(() => {
              const art = categoryArt(category.slug);
              const heroImage = category.imageUrl || art;
              return heroImage ? (
                <SmartImage
                  src={category.imageUrl || art}
                  fallbackSrc={art}
                  alt={category.name}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : null;
            })()}
          </div>
        </div>
      </section>

      {children.length > 0 && (
        <section className="container section">
          <h2>Shop by subcategory</h2>
          <div className="subcategory-grid">
            {children.map((child: any) => (
              <Link key={child.id} className="subcategory-card" href={`/categories/${child.slug}`}>
                {(() => {
                  const art = categoryArt(child.slug);
                  const childImage = child.imageUrl || art;
                  return childImage ? (
                    <SmartImage src={child.imageUrl || art} fallbackSrc={art} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  ) : null;
                })()}
                <div>
                  <strong>{child.name}</strong>
                  {child.description && <small>{child.description}</small>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container section catalog">
        <CatalogFilters
          facets={facets}
          selectedBrands={selectedBrands}
          selectedConditions={selectedConditions}
          selectedTags={selectedTags}
          inStockOnly={inStockOnly}
          minPrice={filters.minPrice}
          maxPrice={filters.maxPrice}
          onChange={update}
          onPriceRangeChange={updatePrice}
          mainBrands={mainBrands}
          onClearAll={clearAll}
          activeCount={activeChips.length}
          totalResults={total}
        />

        <div>
          {activeChips.length > 0 && (
            <div className="filter-chips" aria-label="Active filters">
              {activeChips.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className="filter-chip"
                  onClick={() => removeChip(filter.key)}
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

          <div className="catalog-head">
            <h2>Products in {category.name}</h2>
            <small aria-live="polite">
              {total > 0
                ? `Showing ${showingFrom.toLocaleString("en-NG")}–${showingTo.toLocaleString("en-NG")} of ${total.toLocaleString("en-NG")} products`
                : loading
                  ? "Loading products…"
                  : "No products"}
            </small>
            <label className="field inline">
              <span>Sort</span>
              <select value={sort} onChange={(event) => update("sort", event.target.value)}>
                {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="field inline">
              <span>Show</span>
              <select value={pageSize} onChange={(event) => update("pageSize", event.target.value)}>
                {PAGE_SIZES.map((sizeOption) => <option key={sizeOption} value={sizeOption}>{sizeOption}</option>)}
              </select>
            </label>
            <div className="view-toggle" role="group" aria-label="Layout">
              <button
                type="button"
                className={view === "grid" ? "active" : ""}
                aria-pressed={view === "grid"}
                title="Grid view"
                onClick={() => setView("grid")}
              >
                Grid
              </button>
              <button
                type="button"
                className={view === "list" ? "active" : ""}
                aria-pressed={view === "list"}
                title="List view"
                onClick={() => setView("list")}
              >
                List
              </button>
            </div>
          </div>
          <ErrorNote error={error} />
          {loading && products.length === 0 && previous.length === 0 ? (
            view === "grid" ? (
              <div className="product-grid">
                {Array.from({ length: size }, (_, index) => <SkeletonCard key={index} />)}
              </div>
            ) : (
              <div className="product-list">
                {Array.from({ length: size }, (_, index) => <SkeletonRow key={index} />)}
              </div>
            )
          ) : loading && showResults.length > 0 ? (
            <div className={view === "grid" ? "product-grid dimmed" : "product-list dimmed"}>
              {showResults.map((product: any) =>
                view === "grid" ? <ProductCard key={product.id} product={product} /> : <ProductListRow key={product.id} product={product} />,
              )}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="No products match your filters"
              hint="Try removing some filters, or request a quote for what you need."
              action={
                <div className="empty-links">
                  <button type="button" className="linklike" onClick={clearAll}>Clear all filters</button>
                  <Link className="button primary" href="/quote">Request a quote</Link>
                </div>
              }
            />
          ) : view === "grid" ? (
            <div className="product-grid">
              {products.map((product: any) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="product-list">
              {products.map((product: any) => (
                <ProductListRow key={product.id} product={product} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav className="pagination" aria-label="Category pages">
              <button type="button" disabled={paginationPage <= 1} onClick={() => update("page", String(paginationPage - 1))}>
                Prev
              </button>
              {Array.from({ length: Math.min(totalPages, 10) }, (_, index) => index + 1).map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  className={pageNumber === paginationPage ? "active" : ""}
                  onClick={() => update("page", String(pageNumber))}
                >
                  {pageNumber}
                </button>
              ))}
              <button
                type="button"
                disabled={paginationPage >= totalPages}
                onClick={() => update("page", String(paginationPage + 1))}
              >
                Next
              </button>
            </nav>
          )}
        </div>
      </section>
    </main>
  );
}

function Spinner() {
  return <p className="muted state-note">Loading…</p>;
}

export async function getServerSideProps({ query, res }: any) {
  const slug = typeof query.slug === "string" ? query.slug : "";
  if (!slug) return { props: {} };
  const sort = (query.sort as string) || "newest";
  const rawShow = (query.pageSize as string) ?? (query.show as string) ?? "24";
  const pageSize = LEGACY_PAGE_SIZES[rawShow] ?? (PAGE_SIZES.includes(rawShow) ? rawShow : "24");
  const search = new URLSearchParams();
  search.set("categorySlug", slug);
  for (const key of ["brand", "condition", "minPrice", "maxPrice", "availability", "tag"] as const) {
    const value = (query[key] as string) ?? "";
    if (value) search.set(key, value);
  }
  search.set("sort", sort);
  search.set("page", String(Number(query.page ?? 1)));
  search.set("pageSize", pageSize);
  const [categories, listing] = await Promise.all([
    serverGet("/api/categories"),
    serverGet(`/api/products/search?${search.toString()}`),
  ]);
  if (categories?.data != null && listing != null) {
    setPublicPageCache(res);
  }
  return {
    props: {
      initialCategories: categories?.data ?? null,
      initialData: listing ?? null,
    },
  };
}
