import { useEffect, useState } from "react";
import Link from "next/link";
import { api, serverGet, setPublicPageCache } from "../lib/api";
import { Spinner, ProductCard } from "../components/ui";
import { TOP_BRANDS, brandSlug } from "../lib/brands";
import Seo from "../components/Seo";
import SmartImage from "../components/SmartImage";
import { categoryArt } from "../lib/images";

// Preferred order for the hero quick-links; matched against the live
// top-level categories by name, with a static fallback when the API is down.
const HERO_CATEGORY_KEYS = ["router", "switch", "firewall", "wireless", "server", "storage", "security", "access"];

const FALLBACK_HERO_CATEGORIES = [
  { name: "Routers", slug: "routers" },
  { name: "Switches", slug: "switches" },
  { name: "Firewalls", slug: "firewalls" },
  { name: "Wireless", slug: "wireless" },
  { name: "Servers", slug: "servers" },
  { name: "Storage", slug: "storage" },
];

const EMPTY_HOME = {
  banners: [],
  categories: [],
  featuredProducts: [],
  manufacturers: [],
  faqs: [],
};

function heroCategoryLinks(categories: any[]) {
  const topLevel = categories.filter((category) => !category.parentId);
  const matched: any[] = [];
  for (const key of HERO_CATEGORY_KEYS) {
    const found = topLevel.find(
      (category) =>
        category.name.toLowerCase().includes(key) &&
        !matched.some((entry) => entry.id === category.id),
    );
    if (found) matched.push(found);
  }
  for (const category of topLevel) {
    if (matched.length >= 6) break;
    if (!matched.some((entry) => entry.id === category.id)) matched.push(category);
  }
  return matched.slice(0, 6);
}

// Real product photos (served from /public/products) floating around the
// hero copy on large screens, instead of drawn illustrations.
const HERO_ART = [
  { src: "/products/cisco-catalyst-9500.jpg", className: "art art-switch" },
  { src: "/products/aruba-access-point.jpg", className: "art art-ap-top" },
  { src: "/products/dell-rack-server.jpg", className: "art art-server" },
  { src: "/products/fortinet-fortigate.jpg", className: "art art-firewall" },
  { src: "/products/5g-router.jpg", className: "art art-router" },
  { src: "/products/d-link-access-point.jpg", className: "art art-ap-bottom" },
];

function ProcurementHero({ categories }: { categories: any[] }) {
  const links = heroCategoryLinks(categories);
  const quickLinks = links.length >= 3 ? links : FALLBACK_HERO_CATEGORIES;
  return (
    <div className="procurement-hero">
      <div className="procurement-art" aria-hidden="true">
        {HERO_ART.map((art) => (
          <span key={art.src} className={art.className}>
            <img src={art.src} alt="" loading="lazy" />
          </span>
        ))}
      </div>
      <div className="procurement-copy">
        <h1>We Make IT Procurement Easier</h1>
        <p>
          Digimart delivers genuine IT hardware and solutions for your business,
          from the first device to full deployment.
        </p>
        <nav className="procurement-links" aria-label="Shop by category">
          {quickLinks.map((category) => (
            <Link key={category.slug} href={`/categories/${category.slug}`}>
              {category.name}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 5 16 12 9 19" />
              </svg>
            </Link>
          ))}
        </nav>
        <Link className="button primary" href="/products">Go to Store Now</Link>
      </div>
    </div>
  );
}

export default function Home({ initialHome, initialNew }: { initialHome?: any; initialNew?: any[] | null }) {
  const [home, setHome] = useState(initialHome ?? EMPTY_HOME);
  const [newProducts, setNewProducts] = useState<any[]>(initialNew ?? []);

  useEffect(() => {
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const targets = document.querySelectorAll<HTMLElement>(".home-page [data-reveal]");
    if (!targets.length) return;

    const root = document.documentElement;
    root.classList.add("home-motion-ready");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" },
    );

    targets.forEach((target) => observer.observe(target));
    return () => {
      observer.disconnect();
      root.classList.remove("home-motion-ready");
    };
  }, [home]);

  useEffect(() => {
    // Retry only the requests that SSR could not complete. This avoids
    // repeating a successful request when just one of them failed.
    if (!initialHome) {
      api("/api/storefront/home")
        .then((body) => setHome(body?.data ?? EMPTY_HOME))
        // Render the landing page with fallback content even when the API is
        // unreachable, so visitors are never stuck on a spinner.
        .catch(() => setHome(EMPTY_HOME));
    }
    if (initialNew == null) {
      api("/api/products/search?pageSize=12&sort=newest")
        .then((body) => setNewProducts((body?.data ?? []).slice(0, 4)))
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!home) {
    return (
      <main className="home-page">
        <div className="container section"><Spinner /></div>
      </main>
    );
  }

  const categories = home.categories ?? [];
  const faqs = home.faqs ?? [];
  const featuredProducts = (home.featuredProducts ?? []).slice(0, 4);
  const brandStrip = TOP_BRANDS.filter((brand) => brand.logo).slice(0, 12);

  return (
    <main>
      <Seo
        title="Digimart — Enterprise IT Hardware Store in Nigeria"
        description="Buy switches, routers, firewalls, servers and storage from verified global brands. Nationwide delivery, B2B pricing and quotation support across Nigeria."
        path="/"
      />
      <section className="hero">
        <div className="container">
          <ProcurementHero categories={categories} />
        </div>
      </section>

      <section className="container trust-grid" aria-label="Digimart advantages" data-reveal data-reveal-group>
        <article><strong>Fast sourcing</strong><span>Verified suppliers</span></article>
        <article><strong>B2B pricing</strong><span>Volume and contract options</span></article>
        <article><strong>Technical support</strong><span>Pre-sales assistance</span></article>
        <article><strong>Secure checkout</strong><span>Protected payments</span></article>
      </section>

      <section className="container section" aria-label="Shop by category" data-reveal>
        <div className="section-heading">
          <div>
            <span className="eyebrow">Categories</span>
            <h2>Shop by category</h2>
          </div>
          <Link href="/products">All products</Link>
        </div>
        <div className="category-tiles" data-reveal data-reveal-group>
          {categories.slice(0, 10).map((category) => (
            <Link key={category.id} className="category-tile" href={`/categories/${category.slug}`}>
              {(() => {
                const art = categoryArt(category.slug);
                const tileImage = category.imageUrl || art;
                return tileImage ? (
                  <SmartImage src={category.imageUrl || art} fallbackSrc={art} alt="" loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <span className="category-tile-fallback" aria-hidden="true">{category.name.charAt(0)}</span>
                );
              })()}
              <strong>{category.name}</strong>
            </Link>
          ))}
        </div>
      </section>

      {featuredProducts.length > 0 && (
        <section className="container section" aria-label="Featured products" data-reveal>
          <div className="section-heading">
            <div>
              <span className="eyebrow">Picked for you</span>
              <h2>Featured products</h2>
            </div>
            <Link href="/products">View all</Link>
          </div>
          <div className="product-grid" data-reveal data-reveal-group>
            {featuredProducts.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      {newProducts.length > 0 && (
        <section className="container section" aria-label="New arrivals" data-reveal>
          <div className="section-heading">
            <div>
              <span className="eyebrow">Just landed</span>
              <h2>New arrivals</h2>
            </div>
            <Link href="/products?sort=newest">View all</Link>
          </div>
          <div className="product-grid" data-reveal data-reveal-group>
            {newProducts.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      {brandStrip.length > 0 && (
        <section className="container section" aria-label="Shop by brand" data-reveal>
          <div className="section-heading">
            <div>
              <span className="eyebrow">Global brands</span>
              <h2>Shop by brand</h2>
            </div>
            <Link href="/brands">All brands</Link>
          </div>
          <div className="brand-strip" data-reveal data-reveal-group>
            {brandStrip.map((brand) => (
              <Link key={brand.name} className="brand-strip-cell" href={`/brands/${brandSlug(brand.name)}`}>
                <img src={brand.logo} alt={`${brand.name} logo`} loading="lazy" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container section services-band" aria-label="Digimart services" data-reveal>
        <div className="section-heading">
          <div>
            <span className="eyebrow">HubCare services</span>
            <h2>Achieve more with Digimart</h2>
          </div>
        </div>
        <div className="services-grid" data-reveal data-reveal-group>
          <article>
            <strong>Reliable nationwide supply</strong>
            <p>A stocked supply chain for easy IT hardware and product purchases, delivered across Nigeria.</p>
            <Link href="/products">Browse stock &rarr;</Link>
          </article>
          <article>
            <strong>Warranty &amp; after-sales</strong>
            <p>Every order is covered by our warranty promise, with after-sales support through the product lifecycle.</p>
            <Link href="/faq">Warranty details &rarr;</Link>
          </article>
          <article>
            <strong>Bidding &amp; tech assistance</strong>
            <p>For larger projects we provide bidding support, technical guidance and end-to-end solutions.</p>
            <Link href="/quote">Talk to our desk &rarr;</Link>
          </article>
        </div>
      </section>

      <section className="quote-section" id="quote" data-reveal>
        <div className="container quote-grid">
          <div>
            <span className="eyebrow light">Procurement desk</span>
            <h2>Planning a large deployment?</h2>
            <p>Submit quantities and specifications for a tailored quotation within one business day.</p>
          </div>
          <Link className="button light-button" href="/quote">Request a B2B quote</Link>
        </div>
      </section>

      <section className="container about-block" id="about" data-reveal>
        <h2>Digimart: your digital store for enterprise technology</h2>
        <p>
          Digimart helps businesses, schools and public institutions across Nigeria buy
          the technology they need with confidence. From networking and security hardware to
          computing and accessories, every product is sourced from verified suppliers and
          backed by local support. Browse by category, compare specifications, and check out
          securely — or request a tailored quotation for larger deployments.
        </p>
      </section>

      {faqs.length > 0 && (
        <section className="container section" id="faq" data-reveal>
          <div className="section-heading">
            <div>
              <span className="eyebrow">Good to know</span>
              <h2>Frequently asked questions</h2>
            </div>
            <Link href="/faq">All questions</Link>
          </div>
          <div className="faq-list">
            {faqs.slice(0, 6).map((faq) => (
              <details key={faq.id} className="faq-item">
                <summary>{faq.question}</summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

export async function getServerSideProps({ res }: { res: { setHeader: (name: string, value: string) => void } }) {
  const [home, newest] = await Promise.all([
    serverGet("/api/storefront/home"),
    serverGet("/api/products/search?pageSize=12&sort=newest"),
  ]);
  if (home?.data != null && newest?.data != null) {
    setPublicPageCache(res);
  }
  return {
    props: {
      initialHome: home?.data ?? null,
      initialNew: newest?.data == null ? null : newest.data.slice(0, 4),
    },
  };
}
