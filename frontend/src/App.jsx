import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

function App() {
  const [home, setHome] = useState({
    categories: [],
    manufacturers: [],
    featuredProducts: [],
    banners: [],
  });
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [email, setEmail] = useState("");
  const [newsletterMessage, setNewsletterMessage] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/storefront/home`)
      .then((response) => response.ok ? response.json() : null)
      .then((body) => {
        if (body?.data) setHome(body.data);
      })
      .catch(() => undefined);
  }, []);

  const runSearch = async (event) => {
    event.preventDefault();
    const params = new URLSearchParams({ q: search, limit: "12" });
    const response = await fetch(`${API_URL}/api/products/search?${params}`);
    if (!response.ok) {
      setResults([]);
      return;
    }
    const body = await response.json();
    setResults(body.data ?? []);
  };

  return (
    <div className="site-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <span>Secure enterprise delivery across Nigeria</span>
          <nav>
            <a href="#support">Support</a>
            <a href="#quote">Request a quote</a>
            <a href="#account">Business account</a>
          </nav>
        </div>
      </header>

      <nav className="main-nav">
        <div className="container nav-inner">
          <a className="brand" href="#" aria-label="Digital Mart NG home">
            <img className="brand-logo" src="/digimart-logo.svg" alt="Digital Mart NG — Your Digital Store" />
          </a>
          <form className="search" onSubmit={runSearch}>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products, brands or SKUs"
              aria-label="Search products"
            />
            <button type="submit">Search</button>
          </form>
          <div className="nav-actions">
            <button type="button">Account</button>
            <button type="button">Cart <span>0</span></button>
          </div>
        </div>
      </nav>

      <div className="category-bar">
        <div className="container">
          {home.categories.length > 0
            ? home.categories.slice(0, 8).map((category) => (
                <a href="#catalogue" key={category.id}>{category.name}</a>
              ))
            : ["Switches", "Firewalls", "Servers", "Access Points", "Storage", "Cables"].map((name) => (
                <a href="#catalogue" key={name}>{name}</a>
              ))}
        </div>
      </div>

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">Enterprise technology partner</span>
              <h1>Infrastructure that keeps business moving.</h1>
              <p>Source networking, security and data-centre hardware with procurement support built for teams.</p>
              <div className="hero-actions">
                <a className="button primary" href="#catalogue">Shop products</a>
                <a className="button secondary" href="#quote">Request a quotation</a>
              </div>
            </div>
            <div className="hero-panel" aria-label="DigiMart enterprise technology">
              <div className="rack rack-one"><span /><span /><span /></div>
              <div className="rack rack-two"><span /><span /><span /><span /></div>
              <div className="status-card">
                <strong>Network ready</strong>
                <small>Hardware &amp; support</small>
              </div>
            </div>
          </div>
        </section>

        <section className="container trust-grid" aria-label="DigiMart advantages">
          <article><strong>Fast sourcing</strong><span>Verified suppliers</span></article>
          <article><strong>B2B pricing</strong><span>Volume and contract options</span></article>
          <article><strong>Technical support</strong><span>Pre-sales assistance</span></article>
          <article><strong>Secure checkout</strong><span>Protected payments</span></article>
        </section>

        <section className="container section" id="catalogue">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Browse the range</span>
              <h2>{results.length > 0 ? "Search results" : "Popular products"}</h2>
            </div>
            <a href="#catalogue">View all products</a>
          </div>

          <div className="product-grid">
            {(results.length > 0 ? results : home.featuredProducts).slice(0, 8).map((product, index) => (
              <article className="product-card" key={product.id ?? index}>
                <div className="product-visual">
                  <span className="product-tag">{product.brand ?? "Enterprise"}</span>
                  <div className="device-shape"><span /><span /><span /></div>
                </div>
                <div className="product-info">
                  <small>{product.sku ?? "DG-" + (index + 1)}</small>
                  <h3>{product.name ?? "Enterprise networking device"}</h3>
                  <div className="price">
                    ₦{Number(product.salePrice ?? product.price ?? 45000).toLocaleString()}
                  </div>
                  <button type="button">View product</button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="container manufacturer-strip" aria-label="Manufacturers">
          {(home.manufacturers.length > 0
            ? home.manufacturers
            : [{ id: "1", name: "Cisco" }, { id: "2", name: "Fortinet" }, { id: "3", name: "HPE" }, { id: "4", name: "Dell" }]
          ).slice(0, 6).map((manufacturer) => (
            <div key={manufacturer.id}>{manufacturer.name}</div>
          ))}
        </section>

        <section className="quote-section" id="quote">
          <div className="container quote-grid">
            <div>
              <span className="eyebrow light">Procurement desk</span>
              <h2>Planning a large deployment?</h2>
              <p>Submit quantities and specifications for a tailored quotation.</p>
            </div>
            <a className="button light-button" href="#support">Request a B2B quote</a>
          </div>
        </section>
      </main>

      <footer id="support">
        <div className="container footer-grid">
          <div>
            <a className="brand footer-brand" href="#" aria-label="Digital Mart NG home">
              <img className="brand-logo footer-logo" src="/digimart-logo-white.svg" alt="Digital Mart NG — Your Digital Store" />
            </a>
            <p>Enterprise IT hardware, procurement and support.</p>
          </div>
          <div>
            <h3>Shop</h3>
            <a href="#catalogue">Networking</a>
            <a href="#catalogue">Security</a>
            <a href="#catalogue">Servers</a>
          </div>
          <div>
            <h3>Support</h3>
            <a href="#support">Contact us</a>
            <a href="#support">Returns</a>
            <a href="#support">Warranty</a>
          </div>
          <div>
            <h3>Newsletter</h3>
            <form className="newsletter" onSubmit={(event) => {
              event.preventDefault();
              fetch(`${API_URL}/api/storefront/newsletter/subscribe`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ email }),
              }).then((response) => setNewsletterMessage(
                response.ok ? "Thank you for subscribing." : "Unable to subscribe.",
              ));
            }}>
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Business email"
              />
              <button type="submit">Join</button>
            </form>
            <small>{newsletterMessage}</small>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
