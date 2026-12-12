import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { api, getToken } from "../lib/api.js";
import CartDrawer from "./CartDrawer.jsx";

function AccountMenu({ cartCount, onOpenCart }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const cartButton = (
    <button type="button" className="cart-btn" onClick={onOpenCart}>
      Cart{cartCount > 0 && <span>{cartCount}</span>}
    </button>
  );

  const wishlistLink = (
    <Link className="cart-btn" to="/account/wishlist">Wishlist</Link>
  );

  if (!user) {
    return (
      <div className="nav-actions">
        {wishlistLink}
        {cartButton}
        <Link className="ghost-link" to="/login">Sign in</Link>
        <Link className="button primary" to="/register">Create account</Link>
      </div>
    );
  }

  return (
    <div className="nav-actions nav-account">
      {wishlistLink}
      {cartButton}
      <button type="button" onClick={() => setOpen(!open)}>
        {user.firstName ?? "Account"} ▾
      </button>
      {open && (
        <div className="account-menu" onMouseLeave={() => setOpen(false)}>
          <Link to="/account" onClick={() => setOpen(false)}>Dashboard</Link>
          <Link to="/account/orders" onClick={() => setOpen(false)}>Orders</Link>
          <Link to="/account/wishlist" onClick={() => setOpen(false)}>Wishlist</Link>
          <Link to="/account/addresses" onClick={() => setOpen(false)}>Addresses</Link>
          <Link to="/account/notifications" onClick={() => setOpen(false)}>Notifications</Link>
          <Link to="/business" onClick={() => setOpen(false)}>Business portal</Link>
          {user.role === "ADMIN" && (
            <Link to="/admin" onClick={() => setOpen(false)}>Admin console</Link>
          )}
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
          <span>Secure enterprise delivery across Nigeria</span>
          <nav>
            <Link to="/track">Track order</Link>
            <Link to="/support">Support</Link>
            <Link to="/quote">Request a quote</Link>
            <Link to="/business">Business account</Link>
          </nav>
        </div>
      </header>

      <nav className="main-nav">
        <div className="container nav-inner">
          <Link className="brand" to="/" aria-label="Digital Mart NG home">
            <img className="brand-logo" src="/digimart-logo.svg" alt="Digital Mart NG — Your Digital Store" />
          </Link>
          <form className="search" onSubmit={submitSearch} onFocus={() => setShowSuggestions(true)}>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products, brands or SKUs"
              aria-label="Search products"
            />
            <button type="submit">Search</button>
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
          <AccountMenu cartCount={cartCount} onOpenCart={() => setCartOpen(true)} />
        </div>
        <div className="container">
          <button
            type="button"
            className="nav-burger"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
          >
            All categories
          </button>
          {menuOpen && (
            <div className="cat-drawer" onClick={() => setMenuOpen(false)}>
              <Link to="/products">All products</Link>
              <Link to="/products?availability=in_stock">In stock now</Link>
              <Link to="/track">Track order</Link>
              <Link to="/business">Business portal</Link>
              <Link to="/quote">Request a quote</Link>
              <Link to="/support">Support</Link>
              <Link to="/faq">Help &amp; FAQ</Link>
            </div>
          )}
        </div>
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
            <Link to={`/products?categoryId=${category.id}`} key={category.id}>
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
          <Link className="brand footer-brand" to="/" aria-label="Digital Mart NG home">
            <img className="brand-logo footer-logo" src="/digimart-logo-white.svg" alt="Digital Mart NG — Your Digital Store" />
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
