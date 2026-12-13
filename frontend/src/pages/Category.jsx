import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { ProductCard, ErrorNote, Spinner, EmptyState } from "../components/ui.jsx";

// Builds the set of a category and all of its descendant ids so product
// listings cover subcategories as well.
function collectCategoryIds(categories, root) {
  const ids = [root.id];
  const stack = [root.id];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const category of categories) {
      if (category.parentId === current && !ids.includes(category.id)) {
        ids.push(category.id);
        stack.push(category.id);
      }
    }
  }
  return ids;
}

export default function Category() {
  const { slug } = useParams();
  const [categories, setCategories] = useState(null);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setCategories(null);
    setProducts(null);
    setError("");
    let cancelled = false;
    api("/api/categories")
      .then(async (body) => {
        if (cancelled) return;
        const list = body?.data ?? [];
        setCategories(list);
        const category = list.find(
          (entry) => entry.slug === slug || entry.id === slug,
        );
        if (!category) {
          setError("Category not found.");
          return;
        }
        const categoryIds = collectCategoryIds(list, category);
        const results = await Promise.allSettled(
          categoryIds.map((categoryId) =>
            api(
              `/api/products/search?categoryId=${categoryId}&sort=newest&limit=100`,
            ),
          ),
        );
        if (cancelled) return;
        const merged = new Map();
        for (const result of results) {
          for (const product of result.status === "fulfilled" ? result.value?.data ?? [] : []) {
            merged.set(product.id, product);
          }
        }
        setProducts([...merged.values()]);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const category = useMemo(
    () => categories?.find((entry) => entry.slug === slug || entry.id === slug) ?? null,
    [categories, slug],
  );
  const children = useMemo(
    () => (category && categories ? categories.filter((entry) => entry.parentId === category.id) : []),
    [categories, category],
  );
  const parent = useMemo(
    () => (category && categories ? categories.find((entry) => entry.id === category.parentId) ?? null : null),
    [categories, category],
  );
  const brands = useMemo(() => {
    if (!products) return [];
    return [...new Set(products.map((product) => product.brand).filter(Boolean))].slice(0, 12);
  }, [products]);

  if (error && !category) {
    return (
      <main className="container section">
        <ErrorNote error={error} />
        <p className="muted center">
          <Link className="linklike" to="/products">Browse all products instead</Link>
        </p>
      </main>
    );
  }
  if (!categories || !category) {
    return <main className="container section"><Spinner /></main>;
  }

  return (
    <main>
      <section className="category-hero">
        <div className="container">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            {parent ? (
              <>
                <Link to={`/categories/${parent.slug}`}>{parent.name}</Link>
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
                <Link
                  className="button primary"
                  to={`/products?categoryId=${category.id}`}
                >
                  Shop all {category.name}
                </Link>
                <Link className="button ghost" to="/quote">Request a quote</Link>
              </div>
            </div>
            {category.imageUrl && (
              <img src={category.imageUrl} alt={category.name} loading="lazy" />
            )}
          </div>
        </div>
      </section>

      {children.length > 0 && (
        <section className="container section">
          <h2>Shop by subcategory</h2>
          <div className="subcategory-grid">
            {children.map((child) => (
              <Link
                key={child.id}
                className="subcategory-card"
                to={`/categories/${child.slug}`}
              >
                {child.imageUrl && (
                  <img src={child.imageUrl} alt="" loading="lazy" />
                )}
                <div>
                  <strong>{child.name}</strong>
                  {child.description && <small>{child.description}</small>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {brands.length > 0 && (
        <section className="container section category-brands">
          <h2>Shop by brand</h2>
          <div className="brand-chips">
            {brands.map((brand) => (
              <Link
                key={brand}
                className="brand-chip"
                to={`/products?brand=${encodeURIComponent(brand)}&categoryId=${category.id}`}
              >
                {brand}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container section">
        <div className="catalog-head">
          <h2>Products in {category.name}</h2>
          <small>{products ? products.length : "..."} products</small>
        </div>
        <ErrorNote error={error} />
        {products === null ? (
          <Spinner />
        ) : products.length === 0 ? (
          <EmptyState
            title="No products listed yet"
            hint="Check back soon or request a quote for what you need."
            action={<Link className="button primary" to="/quote">Request a quote</Link>}
          />
        ) : (
          <div className="product-grid">
            {products.slice(0, 24).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
        {products !== null && products.length > 24 && (
          <p className="muted center">
            Showing 24 of {products.length} —{" "}
            <Link to={`/products?categoryId=${category.id}`}>view all in the catalogue</Link>
          </p>
        )}
      </section>
    </main>
  );
}
