import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { api, getToken } from "../lib/api.js";
import CartDrawer from "./CartDrawer.jsx";

function CartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="21" r="1.6" />
      <circle cx="19" cy="21" r="1.6" />
      <path d="M2.5 3h2l2.6 12.4a1.6 1.6 0 0 0 1.6 1.3h9.6a1.6 1.6 0 0 0 1.6-1.3L21.5 7H6" />
    </svg>
  );
}

function HeartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </svg>
  );
}

function AccountMenu({ cartCount, onOpenCart }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const cartButton = (
    <button type="button" className="cart-btn icon-btn" onClick={onOpenCart} aria-label="Cart">
      <CartIcon />
      {cartCount > 0 && <span>{cartCount}</span>}
    </button>
  );

  const wishlistLink = (
    <Link className="cart-btn icon-btn wishlist-btn" to="/account/wishlist" aria-label="Wishlist">
      <HeartIcon />
    </Link>
  );

  if (!user) {
    return (
      <div className="nav-actions">
        {cartButton}
        <Link className="signup-link" to="/register">Create account</Link>
        <Link className="icon-btn" to="/login" aria-label="Sign in">
          <PersonIcon />
        </Link>
      </div>
    );
  }

  return (
    <div className="nav-actions nav-account">
      {wishlistLink}
      {cartButton}
      <button type="button" className="icon-btn account-icon" aria-label="Account" onClick={() => setOpen(!open)}>
        <PersonIcon />
      </button>
      {open && (
        <div className="account-menu" onMouseLeave={() => setOpen(false)}>
          <Link to="/account" onClick={() => setOpen(false)}>Dashboard</Link>
          <Link to="/account/orders" onClick={() => setOpen(false)}>Orders</Link>
          <Link to="/account/wishlist" onClick={() => setOpen(false)}>Wishlist</Link>
          <Link to="/account/addresses" onClick={() => setOpen(false)}>Addresses</Link>
          <Link to="/account/notifications" onClick={() => setOpen(false)}>Notifications</Link>
          <Link to="/business" onClick={() => setOpen(false)}>Business portal</Link>
          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate("/");
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [usdRate, setUsdRate] = useState(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const query = search.trim();
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      api(`/api/products/suggestions?q=${encodeURIComponent(query)}`)
        .then((body) => setSuggestions(body?.data ?? []))
        .catch(() => setSuggestions([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!getToken()) {
      setCartCount(0);
      return;
    }
    api("/api/cart")
      .then((body) => {
        const items = body?.data?.items ?? [];
        setCartCount(items.reduce((sum, item) => sum + item.quantity, 0));
      })
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    api("/api/pricing/exchange-rates")
      .then((body) => {
        const rates = (body?.data ?? []).filter(
          (rate) =>
            rate?.sourceCurrency === "USD" &&
            rate?.targetCurrency === "NGN" &&
            rate?.isActive,
        );
        if (rates.length === 0) return;
        const latest = rates.reduce((current, rate) =>
          new Date(rate.effectiveAt).getTime() >
          new Date(current.effectiveAt).getTime()
            ? rate
            : current,
        );
        setUsdRate(Number(latest.rate));
      })
      .catch(() => undefined);
  }, []);

  const submitSearch = (event) => {
    event.preventDefault();
    setShowSuggestions(false);
    navigate(`/products?q=${encodeURIComponent(search)}`);
  };

  const goToProduct = (productId) => {
    setShowSuggestions(false);
    setSearch("");
    navigate(`/products/${productId}`);
  };

  return (
    <div className="site-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <span className="fx-rate">
            {usdRate
              ? `Exchange rate: $1 = ₦${usdRate.toLocaleString("en-NG", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`
              : "Secure enterprise delivery across Nigeria"}
          </span>
          <nav>
            <Link to="/track">Track order</Link>
            <Link to="/support">Support</Link>
            <Link to="/quote">Request a quote</Link>
            <Link to="/business">Business account</Link>
          </nav>
        </div>
      </header>

      <nav className="main-nav">
        <div className="container nav-top">
          <Link className="brand" to="/" aria-label="Digital Hub NG home">
            <img className="brand-logo" src="/digimart-logo.png" alt="Digital Hub NG — Your Digital Store" />
          </Link>
          <form className="search" onSubmit={submitSearch} onFocus={() => setShowSuggestions(true)}>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="I'm looking for..."
              aria-label="Search products"
            />
            <button type="submit" aria-label="Search">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <line x1="16.5" y1="16.5" x2="21" y2="21" />
              </svg>
            </button>
            {showSuggestions && suggestions.length > 0 && (
              <ul className="search-suggestions">
                {suggestions.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => goToProduct(item.id)}>
                      <span>{item.name}</span>
                      <small>{item.sku}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>
          <button
            type="button"
            className="nav-burger"
            aria-label="Menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
          </button>
          <AccountMenu cartCount={cartCount} onOpenCart={() => setCartOpen(true)} />
        </div>
        {mobileOpen && (
          <nav className="container mobile-menu" onClick={() => setMobileOpen(false)}>
            <form className="search mobile-search" onSubmit={submitSearch}>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="I'm looking for..."
                aria-label="Search products"
              />
              <button type="submit" aria-label="Search">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="16.5" y1="16.5" x2="21" y2="21" />
                </svg>
              </button>
            </form>
            <button
              type="button"
              className="mobile-cart"
              onClick={() => {
                setMobileOpen(false);
                setCartOpen(true);
              }}
            >
              Cart{cartCount > 0 ? ` (${cartCount})` : ""}
            </button>
            <NavLink to="/products">Products</NavLink>
            <NavLink to="/products?availability=in_stock">Promotions</NavLink>
            <NavLink to="/account/wishlist">Wishlist</NavLink>
            <NavLink to="/quote">Request a quote</NavLink>
            <NavLink to="/track">Track order</NavLink>
            <NavLink to="/support">Support</NavLink>
            <NavLink to="/faq">Help &amp; FAQ</NavLink>
            <NavLink to="/business">Business portal</NavLink>
            <NavLink to="/contact">About Us</NavLink>
          </nav>
        )}
        <div className="container nav-menu">
          <button
            type="button"
            className="menu-item"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
            Products
          </button>
          <NavLink className="menu-item" to="/products">Brands</NavLink>
          <NavLink className="menu-item" to="/support">Services</NavLink>
          <NavLink className="menu-item" to="/business">Solutions</NavLink>
          <NavLink className="menu-item" to="/products?availability=in_stock">Promotions</NavLink>
          <NavLink className="menu-item" to="/quote">Partners</NavLink>
          <NavLink className="menu-item" to="/contact">About Us</NavLink>
        </div>
        {menuOpen && (
          <div className="container" onClick={() => setMenuOpen(false)}>
            <div className="cat-drawer">
              <Link to="/products">All products</Link>
              <Link to="/products?availability=in_stock">In stock now</Link>
              <Link to="/track">Track order</Link>
              <Link to="/business">Business portal</Link>
              <Link to="/quote">Request a quote</Link>
              <Link to="/support">Support</Link>
              <Link to="/faq">Help &amp; FAQ</Link>
            </div>
          </div>
        )}
      </nav>

      <CategoryBar />

      {children}

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} onCountChange={setCartCount} />

      <Footer />
    </div>
  );
}

function CategoryBar() {
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    api("/api/categories")
      .then((body) => setCategories((body?.data ?? []).slice(0, 8)))
      .catch(() => undefined);
  }, []);
  return (
    <div className="category-bar">
      <div className="container">
        {categories.length > 0 ? (
          categories.map((category) => (
            <Link to={`/categories/${category.slug}`} key={category.id}>
              {category.name}
            </Link>
          ))
        ) : (
          ["Switches", "Firewalls", "Servers", "Access Points", "Storage", "Cables"].map((name) => (
            <Link to={`/products?q=${encodeURIComponent(name)}`} key={name}>{name}</Link>
          ))
        )}
      </div>
    </div>
  );
}

function Footer() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  return (
    <footer id="support">
      <div className="container footer-grid">
        <div>
          <Link className="brand footer-brand" to="/" aria-label="Digital Hub NG home">
            <img className="brand-logo footer-logo" src="/digimart-logo.png" alt="Digital Hub NG — Your Digital Store" />
          </Link>
          <p>Enterprise IT hardware, procurement and support.</p>
        </div>
        <div>
          <h3>Shop</h3>
          <Link to="/products">All products</Link>
          <Link to="/products?availability=in_stock">In stock</Link>
          <Link to="/quote">Request a quote</Link>
        </div>
        <div>
          <h3>Support</h3>
          <Link to="/support">Contact us</Link>
          <Link to="/faq">FAQ</Link>
          <Link to="/pages/returns">Returns</Link>
        </div>
        <div>
          <h3>Newsletter</h3>
          <form className="newsletter" onSubmit={async (event) => {
            event.preventDefault();
            try {
              await api("/api/storefront/newsletter/subscribe", {
                method: "POST",
                body: { email },
              });
              setMessage("Thank you for subscribing.");
            } catch (error) {
              setMessage(error.message);
            }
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
          <small>{message}</small>
        </div>
      </div>
    </footer>
  );
}
