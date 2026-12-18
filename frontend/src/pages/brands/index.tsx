import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";
import { ErrorNote, Spinner } from "../../components/ui";
import SmartImage from "../../components/SmartImage";
import { brandArt } from "../../lib/images";

export default function Brands() {
  const [brands, setBrands] = useState<any[]>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api("/api/brands")
      .then((body: any) => setBrands(body?.data ?? []))
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="container section">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <strong>Brands</strong>
      </nav>
      <h1>Shop by brand</h1>
      <ErrorNote error={error} />
      {loading ? (
        <Spinner />
      ) : brands === null ? null : brands.length === 0 ? (
        <p className="muted">No brands listed yet.</p>
      ) : (
        <div className="subcategory-grid">
          {brands.map((brand) => (
            <Link key={brand.id} className="subcategory-card" href={`/brands/${brand.slug}`}>
              {(brand.logoUrl || brandArt(brand.slug)) && (
                <SmartImage src={brand.logoUrl || brandArt(brand.slug)} fallbackSrc={brandArt(brand.slug)} alt="" loading="lazy" />
              )}
              <div>
                <strong>{brand.name}</strong>
                {brand.productCount > 0 && <small>{brand.productCount} products</small>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
