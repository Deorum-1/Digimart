import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../lib/api";
import { Spinner } from "../components/ui";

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
          <Link className="button primary" href={slide.to}>{slide.cta ?? "Learn more"}</Link>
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
            {banner.linkUrl && <Link href={banner.linkUrl}>Learn more</Link>}
          </div>
        ))
      ) : (
        <>
          <div className="side-promo">
            <strong>{first ? `Shop ${first.name}` : "Shop by category"}</strong>
            <small>Genuine hardware, ready to ship</small>
            <Link href={first ? `/categories/${first.slug}` : "/products"}>Browse now</Link>
          </div>
          <div className="side-promo alt">
            <strong>Need volume pricing?</strong>
            <small>Quotes back within one business day</small>
            <Link href="/quote">Request a quote</Link>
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
      // Render the landing page with fallback content even when the API is
      // unreachable, so visitors are never stuck on a spinner.
      .catch(() =>
        setHome({ banners: [], categories: [], featuredProducts: [], manufacturers: [], faqs: [] })
      );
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
  const faqs = home.faqs ?? [];

  return (
    <main>
      <section className="hero">
        <div className="container hero-layout">
          <HeroSlider banners={banners} />
          <SidePromos banners={banners} categories={categories} />
        </div>
      </section>

      <section className="container trust-grid" aria-label="Digital Hub NG advantages">
        <article><strong>Fast sourcing</strong><span>Verified suppliers</span></article>
        <article><strong>B2B pricing</strong><span>Volume and contract options</span></article>
        <article><strong>Technical support</strong><span>Pre-sales assistance</span></article>
        <article><strong>Secure checkout</strong><span>Protected payments</span></article>
      </section>

      <section className="container section intro-band" id="about-intro">
        <div className="intro-band-copy">
          <span className="eyebrow">One-stop technology supplier</span>
          <h2>We make IT procurement easier</h2>
          <p>
            Digital Hub NG is a Nigerian technology store that delivers hardware and
            solutions for your business — from the first device to full deployment.
          </p>
          <div className="intro-band-links">
            {categories.slice(0, 6).map((category) => (
              <Link key={category.id} href={`/categories/${category.slug}`}>
                {category.name} <span aria-hidden="true">&gt;</span>
              </Link>
            ))}
          </div>
        </div>
        <Link className="button primary intro-band-cta" href="/products">Go to store now</Link>
      </section>

      <section className="container section services-band" aria-label="Digital Hub NG services">
        <div className="section-heading">
          <div>
            <span className="eyebrow">HubCare services</span>
            <h2>Achieve more with Digital Hub</h2>
          </div>
        </div>
        <div className="services-grid">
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

      <section className="quote-section" id="quote">
        <div className="container quote-grid">
          <div>
            <span className="eyebrow light">Procurement desk</span>
            <h2>Planning a large deployment?</h2>
            <p>Submit quantities and specifications for a tailored quotation within one business day.</p>
          </div>
          <Link className="button light-button" href="/quote">Request a B2B quote</Link>
        </div>
      </section>

      <section className="container about-block" id="about">
        <h2>Digital Hub NG: your digital store for enterprise technology</h2>
        <p>
          Digital Hub NG helps businesses, schools and public institutions across Nigeria buy
          the technology they need with confidence. From networking and security hardware to
          computing and accessories, every product is sourced from verified suppliers and
          backed by local support. Browse by category, compare specifications, and check out
          securely — or request a tailored quotation for larger deployments.
        </p>
      </section>

      {faqs.length > 0 && (
        <section className="container section" id="faq">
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
