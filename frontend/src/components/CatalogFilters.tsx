import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export type Facets = {
  brands: { slug: string; name: string; count: number }[];
  conditions: { value: string; count: number }[];
  inStock: number;
  priceRange: { min: number; max: number };
  tags: { value: string; count: number }[];
};

export const CONDITION_LABELS: Record<string, string> = {
  NEW: "New",
  REFURBISHED: "Refurbished",
  USED: "Used",
};

export const TAG_LABELS: Record<string, string> = {
  on_sale: "On Sale",
  new_arrivals: "New Arrivals",
  low_stock: "Low Stock",
};

const BRAND_PAGE_SIZE = 8;

export function formatNairaShort(value: number): string {
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
}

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

type CatalogFiltersProps = {
  facets: Facets | null;
  selectedBrands: string[];
  selectedConditions: string[];
  selectedTags: string[];
  inStockOnly: boolean;
  minPrice: string;
  maxPrice: string;
  onChange: (key: string, value: string) => void;
  // Commit both price bounds in a single URL update, so the second bound cannot
  // overwrite the first with a stale snapshot.
  onPriceRangeChange?: (next: { minPrice: string; maxPrice: string }) => void;
  // Main brands shown as quick-filter chips above the full brand list.
  mainBrands?: string[];
  onClearAll: () => void;
  activeCount: number;
  totalResults: number;
  children?: React.ReactNode;
};

// Facet-driven filter panel shared by /products and /categories/[slug].
// Renders the desktop accordion inline and a mobile (<=768px) Filters
// button that opens a full-height bottom sheet with the same groups.
// All option counts come from the API facets, computed with every other
// active filter applied, so they stay correct as filters change.
export default function CatalogFilters({
  facets,
  selectedBrands,
  selectedConditions,
  selectedTags,
  inStockOnly,
  minPrice,
  maxPrice,
  onChange,
  onPriceRangeChange,
  mainBrands = [],
  onClearAll,
  activeCount,
  totalResults,
  children,
}: CatalogFiltersProps) {
  const [openSections, setOpenSections] = useState({
    price: true,
    condition: true,
    stock: true,
    brand: true,
    tags: true,
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [brandQuery, setBrandQuery] = useState("");
  const [showAllBrands, setShowAllBrands] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  // Keyboard focus lifecycle for the mobile filter dialog: move focus in when
  // opened, keep Tab inside, close on Escape, and restore focus on dismissal.
  useEffect(() => {
    if (!sheetOpen) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    const focusable = () =>
      Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("disabled") && element.offsetParent !== null);
    const initial = focusable()[0];
    initial?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSheetOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (active === first || !sheet.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      filterButtonRef.current?.focus();
    };
  }, [sheetOpen]);

  // Price inputs debounce 400ms before they hit the URL.
  const [priceDraft, setPriceDraft] = useState({ min: minPrice, max: maxPrice });
  const priceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Latest values for the debounced callback, so a draft retained across a
  // re-render applies against the current state rather than a stale closure.
  const latestPriceDraft = useRef(priceDraft);
  latestPriceDraft.current = priceDraft;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onPriceRangeChangeRef = useRef(onPriceRangeChange);
  onPriceRangeChangeRef.current = onPriceRangeChange;

  const cancelPendingPrice = () => {
    if (priceTimer.current) {
      clearTimeout(priceTimer.current);
      priceTimer.current = null;
    }
  };

  useEffect(() => {
    setPriceDraft({ min: minPrice, max: maxPrice });
  }, [minPrice, maxPrice]);

  // Cancel a pending debounce when the filter state is reset externally
  // (Clear all, navigation) or when the component unmounts.
  useEffect(() => cancelPendingPrice, []);
  useEffect(() => {
    cancelPendingPrice();
  }, [minPrice, maxPrice]);

  const applyPriceDraft = (next: { min: string; max: string }) => {
    let min = next.min.replace(/[^0-9.]/g, "");
    let max = next.max.replace(/[^0-9.]/g, "");
    const minValue = Number(min);
    const maxValue = Number(max);
    // Validate: negatives clamp to 0; min > max swaps so the range stays valid.
    if (min !== "" && minValue < 0) min = "0";
    if (max !== "" && maxValue < 0) max = "0";
    if (min !== "" && max !== "" && Number(min) > Number(max)) {
      const swap = min;
      min = max;
      max = swap;
      setPriceDraft({ min, max });
    }
    if (onPriceRangeChangeRef.current) {
      onPriceRangeChangeRef.current({ minPrice: min, maxPrice: max });
    } else {
      onChangeRef.current("minPrice", min);
      onChangeRef.current("maxPrice", max);
    }
  };

  const onPriceChange = (key: "min" | "max", value: string) => {
    const next = { ...latestPriceDraft.current, [key]: value };
    setPriceDraft(next);
    latestPriceDraft.current = next;
    cancelPendingPrice();
    priceTimer.current = setTimeout(() => {
      priceTimer.current = null;
      applyPriceDraft(latestPriceDraft.current);
    }, 400);
  };

  const handleClearAll = () => {
    cancelPendingPrice();
    onClearAll();
  };

  // Merge facet brands with the selected ones (a selected brand may have a
  // zero count under the other filters — keep it visible and checked).
  // The API can list the same brand twice (linked rows vs raw brand text),
  // so merge duplicates by name before rendering.
  const mergedBrands = new Map<string, { slug: string; name: string; count: number }>();
  for (const brand of facets?.brands ?? []) {
    const key = `${brand.slug}|${brand.name}`.toLowerCase();
    const existing = mergedBrands.get(key);
    if (existing) existing.count += brand.count;
    else mergedBrands.set(key, { ...brand });
  }
  const allBrands = [...mergedBrands.values()];
  const selectedMissing = selectedBrands
    .filter((name) => !allBrands.some((brand) => brand.name === name))
    .map((name) => ({ slug: name.toLowerCase(), name, count: 0 }));
  const brandList = [...allBrands, ...selectedMissing].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const searchedBrands = brandQuery
    ? brandList.filter((brand) => brand.name.toLowerCase().includes(brandQuery.toLowerCase()))
    : brandList;
  const visibleBrands = showAllBrands || brandQuery
    ? searchedBrands
    : searchedBrands.slice(0, BRAND_PAGE_SIZE);

  const toggleBrand = (name: string) => {
    const next = selectedBrands.includes(name)
      ? selectedBrands.filter((entry) => entry !== name)
      : [...selectedBrands, name];
    onChange("brand", next.join(","));
  };

  const toggleCondition = (value: string) => {
    const next = selectedConditions.includes(value)
      ? selectedConditions.filter((entry) => entry !== value)
      : [...selectedConditions, value];
    onChange("condition", next.join(","));
  };

  const toggleTag = (value: string) => {
    const next = selectedTags.includes(value)
      ? selectedTags.filter((entry) => entry !== value)
      : [...selectedTags, value];
    onChange("tag", next.join(","));
  };

  const conditions = facets?.conditions ?? [];
  const priceRange = facets?.priceRange ?? null;
  const manyBrands = brandList.length > 15;
  const moreBrandCount = searchedBrands.length - visibleBrands.length;

  const groups = (
    <>
      <section className="acc-section">
        <button
          type="button"
          className="acc-head"
          onClick={() => setOpenSections((s) => ({ ...s, price: !s.price }))}
          aria-expanded={openSections.price}
        >
          PRICE
          <Chevron open={openSections.price} />
        </button>
        {openSections.price && (
          <div className="acc-body price-box">
            <div className="price-inputs">
              <span className="currency">₦</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="0"
                value={priceDraft.min}
                onChange={(event) => onPriceChange("min", event.target.value)}
                aria-label="Minimum price"
              />
              <span className="price-dash">–</span>
              <span className="currency">₦</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="Max"
                value={priceDraft.max}
                onChange={(event) => onPriceChange("max", event.target.value)}
                aria-label="Maximum price"
              />
            </div>
            {priceRange && (
              <small className="muted">
                Range in results: {formatNairaShort(priceRange.min)} – {formatNairaShort(priceRange.max)}
              </small>
            )}
            {totalResults > 0 && (
              <small className="muted">{totalResults.toLocaleString("en-NG")} products</small>
            )}
          </div>
        )}
      </section>

      {conditions.length > 0 && (
        <section className="acc-section">
          <button
            type="button"
            className="acc-head"
            onClick={() => setOpenSections((s) => ({ ...s, condition: !s.condition }))}
            aria-expanded={openSections.condition}
          >
            CONDITION
            <Chevron open={openSections.condition} />
          </button>
          {openSections.condition && (
            <div className="acc-body">
              {conditions.map((condition) => {
                const checked = selectedConditions.includes(condition.value);
                const zero = condition.count === 0 && !checked;
                return (
                  <label
                    key={condition.value}
                    className={zero ? "acc-check disabled" : "acc-check"}
                    aria-disabled={zero}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={zero}
                      onChange={() => toggleCondition(condition.value)}
                    />
                    {CONDITION_LABELS[condition.value] ?? condition.value} ({condition.count})
                  </label>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="acc-section">
        <button
          type="button"
          className="acc-head"
          onClick={() => setOpenSections((s) => ({ ...s, stock: !s.stock }))}
          aria-expanded={openSections.stock}
        >
          IN STOCK
          <Chevron open={openSections.stock} />
        </button>
        {openSections.stock && (
          <div className="acc-body">
            <label className={facets && facets.inStock === 0 && !inStockOnly ? "acc-check disabled" : "acc-check"}>
              <input
                type="checkbox"
                checked={inStockOnly}
                disabled={Boolean(facets) && facets!.inStock === 0 && !inStockOnly}
                onChange={(event) => onChange("availability", event.target.checked ? "in_stock" : "")}
              />
              Yes{facets ? ` (${facets.inStock.toLocaleString("en-NG")})` : ""}
            </label>
          </div>
        )}
      </section>

      {(mainBrands.length > 0 || brandList.length > 0) && (
      <section className="acc-section">
        <button
          type="button"
          className="acc-head"
          onClick={() => setOpenSections((s) => ({ ...s, brand: !s.brand }))}
          aria-expanded={openSections.brand}
        >
          BRAND
          <Chevron open={openSections.brand} />
        </button>
        {openSections.brand && (
          <div className="acc-body">
            {mainBrands.length > 0 && (
              <div className="quick-brands" aria-label="Main brands">
                <small className="muted quick-brands-label">Popular brands</small>
                <div className="quick-brand-chips">
                  {mainBrands.map((name) => {
                    const checked = selectedBrands.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        className={checked ? "brand-chip active" : "brand-chip"}
                        aria-pressed={checked}
                        onClick={() => toggleBrand(name)}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {manyBrands && (
              <input
                type="search"
                className="brand-search"
                placeholder="Search brands…"
                value={brandQuery}
                onChange={(event) => setBrandQuery(event.target.value)}
                aria-label="Search brands"
              />
            )}
            {visibleBrands.map((brand) => {
              const checked = selectedBrands.includes(brand.name);
              const zero = brand.count === 0 && !checked;
              return (
                <label key={brand.slug || brand.name} className={zero ? "acc-check disabled" : "acc-check"}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={zero}
                    onChange={() => toggleBrand(brand.name)}
                  />
                  {brand.name} ({brand.count})
                </label>
              );
            })}
            {!brandQuery && moreBrandCount > 0 && (
              <button
                type="button"
                className="linklike show-more"
                onClick={() => setShowAllBrands(true)}
              >
                Show {moreBrandCount} more
              </button>
            )}
            {showAllBrands && !brandQuery && brandList.length > BRAND_PAGE_SIZE && (
              <button type="button" className="linklike show-more" onClick={() => setShowAllBrands(false)}>
                Show fewer
              </button>
            )}
            {brandList.length === 0 && <small className="muted">No brands to filter</small>}
          </div>
        )}
      </section>
      )}

      {(facets?.tags?.length ?? 0) > 0 && (
        <section className="acc-section">
          <button
            type="button"
            className="acc-head"
            onClick={() => setOpenSections((s) => ({ ...s, tags: !s.tags }))}
            aria-expanded={openSections.tags}
          >
            TAGS
            <Chevron open={openSections.tags} />
          </button>
          {openSections.tags && (
            <div className="acc-body">
              {(facets?.tags ?? []).map((tag) => {
                const checked = selectedTags.includes(tag.value);
                const zero = tag.count === 0 && !checked;
                return (
                  <label key={tag.value} className={zero ? "acc-check disabled" : "acc-check"} aria-disabled={zero}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={zero}
                      onChange={() => toggleTag(tag.value)}
                    />
                    {TAG_LABELS[tag.value] ?? tag.value} ({tag.count})
                  </label>
                );
              })}
            </div>
          )}
        </section>
      )}

      {children}
    </>
  );

  return (
    <>
      <aside className="filters shopby">
        {groups}
      </aside>

      <button
        type="button"
        ref={filterButtonRef}
        className="mobile-filter-btn"
        aria-expanded={sheetOpen}
        aria-haspopup="dialog"
        onClick={() => setSheetOpen(true)}
      >
        Filters
        {activeCount > 0 && <span className="filter-badge">{activeCount}</span>}
      </button>

      {sheetOpen && (
        <div className="bottom-sheet-overlay" onClick={() => setSheetOpen(false)}>
          <div
            ref={sheetRef}
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Product filters"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="bottom-sheet-head">
              <strong>Filters</strong>
              <button
                type="button"
                className="sheet-close"
                aria-label="Close filters"
                onClick={() => setSheetOpen(false)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <line x1="5" y1="5" x2="19" y2="19" />
                  <line x1="19" y1="5" x2="5" y2="19" />
                </svg>
              </button>
            </div>
            <div className="bottom-sheet-body">{groups}</div>
            <div className="bottom-sheet-foot">
              <button type="button" className="sheet-btn ghost" onClick={handleClearAll}>
                Clear all
              </button>
              <button type="button" className="sheet-btn primary" onClick={() => setSheetOpen(false)}>
                Show {totalResults.toLocaleString("en-NG")} results
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function filterChipLabels(options: {
  selectedBrands: string[];
  selectedConditions: string[];
  selectedTags: string[];
  inStockOnly: boolean;
  minPrice: string;
  maxPrice: string;
}) {
  const chips: { key: string; label: string }[] = [];
  for (const brand of options.selectedBrands) {
    chips.push({ key: `brand:${brand}`, label: `Brand: ${brand}` });
  }
  for (const condition of options.selectedConditions) {
    chips.push({
      key: `condition:${condition}`,
      label: `Condition: ${CONDITION_LABELS[condition] ?? condition}`,
    });
  }
  for (const tag of options.selectedTags) {
    chips.push({ key: `tag:${tag}`, label: `Tag: ${TAG_LABELS[tag] ?? tag}` });
  }
  if (options.inStockOnly) chips.push({ key: "availability", label: "In stock" });
  if (options.minPrice || options.maxPrice) {
    chips.push({
      key: "price",
      label: `${formatNairaShort(Number(options.minPrice || 0))} – ${options.maxPrice ? formatNairaShort(Number(options.maxPrice)) : "∞"}`,
    });
  }
  return chips;
}
