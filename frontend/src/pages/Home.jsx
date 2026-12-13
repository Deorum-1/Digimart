import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { ProductCard, Spinner } from "../components/ui.jsx";

const FALLBACK_SLIDES = [
  {
    id: "slide-networking",
    title: "Enterprise networking hardware",
    subtitle: "Switches, routers and wireless from verified global suppliers — with local delivery across Nigeria.",
    cta: "Shop products",
    to: "/products",
    tone: "slide-blue",
  },
  {
    id: "slide-security",
    title: "Security & firewalls built for scale",
    subtitle: "Protect every branch and data centre with next-generation appliances and licensing support.",
    cta: "Explore security",
    to: "/products?q=firewall",
    tone: "slide-orange",
  },
  {
    id: "slide-procurement",
    title: "Procurement that works like your team does",
    subtitle: "Volume pricing, contract options and a dedicated quotation desk for large deployments.",
    cta: "Request a quotation",
    to: "/quote",
    tone: "slide-navy",
  },
];

function SlideContent({ slide, priority }) {
  return (
    <div className={`hero-slide ${slide.tone ?? "slide-blue"}`}>
      <div className="hero-slide-copy">
        {priority && <span className="eyebrow light">Enterprise technology partner</span>}
        <h2>{slide.title}</h2>
        <p>{slide.subtitle}</p>
        {slide.to ? (
          <Link className="button primary" to={slide.to}>{slide.cta ?? "Learn more"}</Link>
        ) : slide.linkUrl ? (
          <a className="button primary" href={slide.linkUrl}>{slide.cta ?? "Learn more"}</a>
        ) : null}
      </div>
    </div>
  );
}

function HeroSlider({ banners }) {
  const slides = banners.length > 0
    ? banners.slice(0, 5).map((banner) => ({
        id: banner.id,
        title: banner.title,
        subtitle: banner.subtitle ?? "",
        cta: banner.linkUrl ? "Learn more" : undefined,
        linkUrl: banner.linkUrl,
        tone: "slide-blue",
      }))
    : FALLBACK_SLIDES;

  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setIndex((current) => (current + 1) % slides.length), 6000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const go = (delta) => setIndex((current) => (current + delta + slides.length) % slides.length);

  return (
    <div className="hero-slider" aria-roledescription="carousel">
      <div className="hero-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((slide, slideIndex) => (
          <div className="hero-slide-cell" key={slide.id} aria-hidden={slideIndex !== index}>
            <SlideContent slide={slide} priority={slideIndex === 0} />
          </div>
        ))}
      </div>
      <button type="button" className="hero-arrow prev" onClick={() => go(-1)} aria-label="Previous slide">&#10094;</button>
      <button type="button" className="hero-arrow next" onClick={() => go(1)} aria-label="Next slide">&#10095;</button>
      <div className="hero-dots">
        {slides.map((slide, slideIndex) => (
          <button
            key={slide.id}
            type="button"
            className={slideIndex === index ? "dot active" : "dot"}
            onClick={() => setIndex(slideIndex)}
            aria-label={`Go to slide ${slideIndex + 1}`}
          />
        ))}
      </div>
    </div>
  );
}

function SidePromos({ banners, categories }) {
  const extras = banners.slice(1, 3);
  const [first, second] = categories;
  return (
    <div className="hero-side">
      {extras.length >= 2 ? (
        extras.map((banner) => (
          <div className="side-promo" key={banner.id}>
            <strong>{banner.title}</strong>
            {banner.subtitle && <small>{banner.subtitle}</small>}
            {banner.linkUrl && <Link to={banner.linkUrl}>Learn more</Link>}
          </div>
        ))
      ) : (
        <>
          <div className="side-promo">
            <strong>{first ? `Shop ${first.name}` : "Shop by category"}</strong>
            <small>Genuine hardware, ready to ship</small>
            <Link to={first ? `/categories/${first.slug}` : "/products"}>Browse now</Link>
          </div>
          <div className="side-promo alt">
            <strong>Need volume pricing?</strong>
            <small>Quotes back within one business day</small>
            <Link to="/quote">Request a quote</Link>
          </div>
        </>
      )}
    </div>
  );
}

export default function Home() {
  const [home, setHome] = useState(null);

  useEffect(() => {
    api("/api/storefront/home")
      .then((body) => setHome(body?.data ?? null))
      .catch(() => setHome(null));
  }, []);

  if (!home) {
    return (
      <main>
        <div className="container section"><Spinner /></div>
      </main>
    );
  }

  const banners = home.banners ?? [];
  const categories = home.categories ?? [];
  const products = home.featuredProducts ?? [];
  const manufacturers = home.manufacturers ?? [];
  const faqs = home.faqs ?? [];
  const hot = products.slice(0, 8);
  const newArrivals = products.slice(8, 16);

  return (
    <main>
      <section className="hero">
        <div className="container hero-layout">
          <HeroSlider banners={banners} />
          <SidePromos banners={banners} categories={categories} />
        </div>
      </section>

      <section className="container trust-grid" aria-label="DigiMart advantages">
        <article><strong>Fast sourcing</strong><span>Verified suppliers</span></article>
        <article><strong>B2B pricing</strong><span>Volume and contract options</span></article>
        <article><strong>Technical support</strong><span>Pre-sales assistance</span></article>
        <article><strong>Secure checkout</strong><span>Protected payments</span></article>
      </section>

      {categories.length > 0 && (
        <section className="container section" id="categories">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Browse the range</span>
              <h2>Shop by category</h2>
            </div>
            <Link to="/products">View all products</Link>
          </div>
          <div className="category-tile-grid">
            {categories.slice(0, 12).map((category, index) => (
              <Link key={category.id} className="category-tile" to={`/categories/${category.slug}`}>
                {category.imageUrl ? (
                  <img className="tile-image" src={category.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className={`tile-glyph glyph-${index % 4}`}>{category.name.charAt(0)}</span>
                )}
                <strong>{category.name}</strong>
                <small>Shop now &rarr;</small>
              </Link>
            ))}
          </div>
        </section>
      )}

      {hot.length > 0 && (
        <section className="container section" id="hot">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Best sellers</span>
              <h2>Hot products</h2>
            </div>
            <Link to="/products">View all products</Link>
          </div>
          <div className="product-grid">
            {hot.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      <section className="quote-section" id="quote">
        <div className="container quote-grid">
          <div>
            <span className="eyebrow light">Procurement desk</span>
            <h2>Planning a large deployment?</h2>
            <p>Submit quantities and specifications for a tailored quotation within one business day.</p>
          </div>
          <Link className="button light-button" to="/quote">Request a B2B quote</Link>
        </div>
      </section>

      {newArrivals.length > 0 && (
        <section className="container section" id="new">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Just landed</span>
              <h2>New arrivals</h2>
            </div>
            <Link to="/products?sort=newest">View all</Link>
          </div>
          <div className="product-grid">
            {newArrivals.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      {manufacturers.length > 0 && (
        <section className="container section" id="brands">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Authorised sourcing</span>
              <h2>Featured brands</h2>
            </div>
          </div>
          <div className="brand-grid">
            {manufacturers.slice(0, 8).map((manufacturer) => (
              <Link key={manufacturer.id} className="brand-tile" to={`/products?q=${encodeURIComponent(manufacturer.name)}`}>
                <span className="brand-mark">{manufacturer.name.charAt(0)}</span>
                {manufacturer.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {faqs.length > 0 && (
        <section className="container section" id="faq">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Good to know</span>
              <h2>Frequently asked questions</h2>
            </div>
            <Link to="/faq">All questions</Link>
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
