import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL must point to the dedicated local test database",
  );
}

const testDatabase = new URL(databaseUrl);
if (
  !["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname) ||
  testDatabase.pathname !== "/digimart_phase1_test"
) {
  throw new Error(
    "Catalog search integration tests only run against localhost/digimart_phase1_test",
  );
}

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

const qs = (params: Record<string, string>) =>
  new URLSearchParams(params).toString();

test("product search: filters, sorting, pagination and facets", async () => {
  const { db } = await import("../src/prisma/db.js");
  const { app } = await import("../src/server.js");
  const suffix = randomUUID().slice(0, 8);

  // Create the fixtures this test relies on in the dedicated test database, so
  // it does not depend on a developer's imported catalog. They are removed
  // again in the finally block below.
  const categoryParent = await db.orm.public.Category.create({
    name: `Search Test Parent ${suffix}`,
    slug: `search-test-parent-${suffix}`,
    isActive: true,
    sortOrder: 0,
  });
  const categoryChild = await db.orm.public.Category.create({
    name: `Search Test Child ${suffix}`,
    slug: `search-test-child-${suffix}`,
    parentId: categoryParent.id,
    isActive: true,
    sortOrder: 0,
  });
  const brandA = await db.orm.public.Brand.create({
    name: `Search Test Brand A ${suffix}`,
    slug: `search-test-brand-a-${suffix}`,
  });
  const brandB = await db.orm.public.Brand.create({
    name: `Search Test Brand B ${suffix}`,
    slug: `search-test-brand-b-${suffix}`,
  });
  const createdProductIds: string[] = [];
  const createProduct = async (input: {
    name: string;
    sku: string;
    slug: string;
    brand: string;
    brandId: string;
    categoryId: string;
    price: string;
    stock: number;
    condition?: string;
  }) => {
    const product = await db.orm.public.Product.create({
      name: input.name,
      sku: input.sku,
      slug: input.slug,
      brand: input.brand,
      brandId: input.brandId,
      categoryId: input.categoryId,
      price: input.price,
      stock: input.stock,
      condition: input.condition ?? "NEW",
      isActive: true,
    });
    createdProductIds.push(product.id);
    return product;
  };
  await createProduct({
    name: "Search Test Router A1",
    sku: `ST-${suffix}-A1`,
    slug: `st-${suffix}-a1`,
    brand: brandA.name,
    brandId: brandA.id,
    categoryId: categoryChild.id,
    price: "120000.00",
    stock: 5,
  });
  await createProduct({
    name: "Search Test Router A2",
    sku: `ST-${suffix}-A2`,
    slug: `st-${suffix}-a2`,
    brand: brandA.name,
    brandId: brandA.id,
    categoryId: categoryChild.id,
    price: "240000.00",
    stock: 0,
  });
  await createProduct({
    name: "Search Test Switch B1",
    sku: `ST-${suffix}-B1`,
    slug: `st-${suffix}-b1`,
    brand: brandB.name,
    brandId: brandB.id,
    categoryId: categoryParent.id,
    price: "480000.00",
    stock: 3,
    condition: "REFURBISHED",
  });

  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const search = async (query: string): Promise<SearchResponse> => {
    const response = await fetch(`${baseUrl}/api/products/search?${query}`);
    return {
      status: response.status,
      ...(await response.json()),
    } as SearchResponse & { status: number };
  };

  try {
    // Scope every assertion to the fixtures' parent category so existing
    // catalog data in the test database cannot affect counts.
    const category = categoryParent.slug;

    // Baseline: newest sort, active products only.
    const baseline = await search(
      qs({ category, sort: "newest", pageSize: "24" }),
    );
    assert.equal(baseline.success, true);
    assert.equal(
      baseline.total,
      3,
      "fixture category should hold exactly the three fixture products",
    );
    assert.equal(baseline.page, 1);
    assert.equal(baseline.pageSize, 24);
    assert.equal(baseline.facets.brands.length, 2);
    assert.ok(baseline.facets.priceRange.max >= baseline.facets.priceRange.min);

    // Each filter alone.
    const brandOnly = await search(
      qs({ category, brand: brandA.name, pageSize: "24" }),
    );
    assert.equal(brandOnly.total, 2);
    assert.ok(
      brandOnly.products.every(
        (product) =>
          (product.brand ?? "").toLowerCase() === brandA.name.toLowerCase(),
      ),
    );

    const stockOnly = await search(
      qs({ category, availability: "in_stock", pageSize: "24" }),
    );
    assert.equal(stockOnly.total, 2);
    assert.ok(
      stockOnly.products.every((product) => product.sku !== `ST-${suffix}-A2`),
    );

    const priceAsc = await search(
      qs({ category, sort: "price_asc", pageSize: "24" }),
    );
    const prices = priceAsc.products.map((product) => Number(product.price));
    assert.deepEqual(
      prices,
      [...prices].sort((a, b) => a - b),
      "price_asc must sort ascending",
    );

    // Combined: two brands plus a price range.
    const combined = await search(
      qs({
        category,
        brand: `${brandA.name},${brandB.name}`,
        minPrice: "0",
        maxPrice: "300000",
        pageSize: "24",
      }),
    );
    assert.equal(combined.total, 2);
    assert.ok(
      combined.products.every(
        (product) =>
          Number(product.price) <= 300000 &&
          [brandA.name.toLowerCase(), brandB.name.toLowerCase()].includes(
            (product.brand ?? "").toLowerCase(),
          ),
      ),
    );

    // Descendant categories: the parent must include everything its child has.
    const childResult = await search(
      qs({ category: categoryChild.slug, pageSize: "12" }),
    );
    const parentResult = await search(
      qs({ category: categoryParent.slug, pageSize: "12" }),
    );
    assert.equal(childResult.total, 2);
    assert.ok(
      parentResult.total >= childResult.total,
      `parent ${categoryParent.slug} (${parentResult.total}) must include child ${categoryChild.slug} (${childResult.total})`,
    );

    // Facet counts: brand counts match the total when that brand is the only filter.
    const facetBrand = baseline.facets.brands.find(
      (brand) => brand.name === brandA.name,
    );
    assert.ok(facetBrand, "brand A facet should be present");
    assert.equal(facetBrand.count, 2);
    const facetCheck = await search(
      qs({ category, brand: facetBrand.name, pageSize: "12" }),
    );
    assert.equal(facetCheck.total, facetBrand.count);

    // The in-stock facet uses every other filter but not availability itself.
    assert.equal(baseline.facets.inStock, 2);

    // Zero results.
    const none = await search(
      qs({ q: "zzz-no-such-product-zzz", pageSize: "24" }),
    );
    assert.equal(none.total, 0);
    assert.equal(none.products.length, 0);

    // Invalid parameters: unknown sort and bad pageSize must 400.
    const badSort = await fetch(`${baseUrl}/api/products/search?sort=hack`);
    assert.equal(badSort.status, 400);
    const badPageSize = await fetch(
      `${baseUrl}/api/products/search?pageSize=13`,
    );
    assert.equal(badPageSize.status, 400);
    const badPage = await fetch(`${baseUrl}/api/products/search?page=0`);
    assert.equal(badPage.status, 400);

    // Sort stability across pages: page 1 and page 2 must not overlap.
    const pageSize = 12;
    const page1 = await search(
      qs({
        category,
        sort: "price_asc",
        pageSize: String(pageSize),
        page: "1",
      }),
    );
    const page2 = await search(
      qs({
        category,
        sort: "price_asc",
        pageSize: String(pageSize),
        page: "2",
      }),
    );
    const page1Ids = new Set(page1.products.map((product) => product.id));
    for (const product of page2.products) {
      assert.ok(
        !page1Ids.has(product.id),
        "pages must not overlap under a stable sort",
      );
    }

    // An out-of-range page returns no rows but still reports the real total.
    const outOfRange = await search(
      qs({ category, sort: "price_asc", pageSize: "12", page: "9" }),
    );
    assert.equal(outOfRange.products.length, 0);
    assert.equal(outOfRange.total, 3);
    assert.equal(outOfRange.pagination.totalPages, 1);

    // Text search still computes facets (not cached, but populated).
    const textSearch = await search(
      qs({ category, q: "router", pageSize: "24" }),
    );
    assert.equal(textSearch.total, 2);
    assert.equal(textSearch.facets.brands.length, 1);
    assert.equal(textSearch.facets.inStock, 1);

    // pageSize legacy alias mapping.
    const legacy = await search(qs({ limit: "20" }));
    assert.equal(legacy.pageSize, 24);
  } finally {
    server.close();
    // Remove the fixtures so the test database is left as it was found.
    for (const id of createdProductIds) {
      await db.orm.public.Product.where({ id }).delete();
    }
    await db.orm.public.Brand.where({ id: brandA.id }).delete();
    await db.orm.public.Brand.where({ id: brandB.id }).delete();
    await db.orm.public.Category.where({ id: categoryChild.id }).delete();
    await db.orm.public.Category.where({ id: categoryParent.id }).delete();
  }
});
