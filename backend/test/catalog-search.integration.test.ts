import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

process.env.NODE_ENV = "test";

type SearchResponse = {
  success: boolean;
  products: { id: string; sku: string; brand: string | null; price: string }[];
  data: { id: string }[];
  total: number;
  page: number;
  pageSize: number;
  facets: {
    brands: { slug: string; name: string; count: number }[];
    conditions: { value: string; count: number }[];
    inStock: number;
    priceRange: { min: number; max: number };
  };
  pagination: { totalPages: number };
  message?: string;
};

const qs = (params: Record<string, string>) => new URLSearchParams(params).toString();

test("product search: filters, sorting, pagination and facets", async () => {
  const { app } = await import("../src/server.js");
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const search = async (query: string): Promise<SearchResponse> => {
    const response = await fetch(`${baseUrl}/api/products/search?${query}`);
    return { status: response.status, ...(await response.json()) } as SearchResponse & { status: number };
  };

  try {
    // Baseline: newest sort, active products only.
    const baseline = await search(qs({ sort: "newest", pageSize: "24" }));
    assert.equal(baseline.success, true);
    assert.ok(baseline.total > 0, "catalogue should not be empty");
    assert.equal(baseline.page, 1);
    assert.equal(baseline.pageSize, 24);
    assert.ok(baseline.facets.brands.length > 0);
    assert.ok(baseline.facets.priceRange.max >= baseline.facets.priceRange.min);

    // Each filter alone.
    const topBrand = baseline.facets.brands[0].name;
    const brandOnly = await search(qs({ brand: topBrand, pageSize: "24" }));
    assert.ok(brandOnly.total > 0);
    assert.ok(brandOnly.products.every((product) => (product.brand ?? "").toLowerCase() === topBrand.toLowerCase()));

    const stockOnly = await search(qs({ availability: "in_stock", pageSize: "24" }));
    assert.equal(stockOnly.total, baseline.facets.inStock);
    assert.ok(stockOnly.total <= baseline.total);

    const newestIds = baseline.products.map((product) => product.id);
    const priceAsc = await search(qs({ sort: "price_asc", pageSize: "24" }));
    const prices = priceAsc.products.map((product) => Number(product.price));
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b), "price_asc must sort ascending");

    // Combined: two brands plus a price range.
    const [brandA, brandB] = baseline.facets.brands.slice(0, 2).map((brand) => brand.name);
    const mid = Math.max(1, Math.floor((baseline.facets.priceRange.min + baseline.facets.priceRange.max) / 4));
    const combined = await search(qs({ brand: `${brandA},${brandB}`, minPrice: "0", maxPrice: String(mid * 10), pageSize: "24" }));
    assert.ok(combined.total <= baseline.total);
    assert.ok(
      combined.products.every(
        (product) => Number(product.price) <= mid * 10
          && [brandA.toLowerCase(), brandB.toLowerCase()].includes((product.brand ?? "").toLowerCase()),
      ),
    );

    // Descendant categories: a sub-category with products returns them, and a
    // parent category must include at least everything its child has.
    const categoriesResponse = await fetch(`${baseUrl}/api/categories`);
    const categoriesBody = (await categoriesResponse.json()) as { data: { id: string; name: string; slug: string; parentId: string | null }[] };
    const children = categoriesBody.data.filter((entry) => entry.parentId && entry.slug);
    let parentChecked = false;
    for (const child of children) {
      const childResult = await search(qs({ category: child.slug, pageSize: "12" }));
      if (childResult.total === 0) continue;
      const parent = categoriesBody.data.find((entry) => entry.id === child.parentId);
      if (!parent?.slug) continue;
      const parentResult = await search(qs({ category: parent.slug, pageSize: "12" }));
      assert.ok(
        parentResult.total >= childResult.total,
        `parent ${parent.slug} (${parentResult.total}) must include child ${child.slug} (${childResult.total})`,
      );
      parentChecked = true;
      break;
    }
    assert.ok(parentChecked, "at least one populated sub-category should exist to verify subtree filtering");

    // Facet counts: brand counts match the total when that brand is the only filter.
    const facetBrand = baseline.facets.brands.find((brand) => brand.count > 0);
    if (facetBrand) {
      const facetCheck = await search(qs({ brand: facetBrand.name, pageSize: "12" }));
      assert.equal(facetCheck.total, facetBrand.count);
    }
    // The in-stock facet uses every other filter but not availability itself.
    assert.equal(typeof baseline.facets.inStock, "number");
    assert.ok(baseline.facets.inStock >= 0);

    // Zero results.
    const none = await search(qs({ q: "zzz-no-such-product-zzz", pageSize: "24" }));
    assert.equal(none.total, 0);
    assert.equal(none.products.length, 0);

    // Invalid parameters: unknown sort and bad pageSize must 400.
    const badSort = await fetch(`${baseUrl}/api/products/search?sort=hack`);
    assert.equal(badSort.status, 400);
    const badPageSize = await fetch(`${baseUrl}/api/products/search?pageSize=13`);
    assert.equal(badPageSize.status, 400);
    const badPage = await fetch(`${baseUrl}/api/products/search?page=0`);
    assert.equal(badPage.status, 400);

    // Sort stability across pages: page 1 and page 2 must not overlap.
    const pageSize = 12;
    const page1 = await search(qs({ sort: "price_asc", pageSize: String(pageSize), page: "1" }));
    const page2 = await search(qs({ sort: "price_asc", pageSize: String(pageSize), page: "2" }));
    const page1Ids = new Set(page1.products.map((product) => product.id));
    for (const product of page2.products) {
      assert.ok(!page1Ids.has(product.id), "pages must not overlap under a stable sort");
    }
    if (page1.products.length === pageSize && page2.products.length > 0) {
      assert.ok(Number(page1.products[pageSize - 1].price) <= Number(page2.products[0].price));
    }

    // pageSize legacy alias mapping.
    const legacy = await search(qs({ limit: "20" }));
    assert.equal(legacy.pageSize, 24);
  } finally {
    server.close();
  }
});
