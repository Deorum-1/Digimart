import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "../lib/auth";
import { api, hasSession } from "../lib/api";
import { TOP_BRANDS, brandSlug } from "../lib/brands";
import { CART_EVENT, COMPARE_EVENT, clearCompare, getCompareIds } from "../lib/compare";
import CartDrawer from "./CartDrawer";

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

function InquiryIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" />
    </svg>
  );
}

function AccountMenu({ cartCount, onOpenCart }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const accountName = user
    ? user.firstName?.trim().toUpperCase() || user.email.toUpperCase()
    : "";

  const inquiryLink = (
    <Link className="header-action" href="/quote">
      <InquiryIcon />
      <span>Inquiry</span>
    </Link>
  );

  const cartButton = (
    <button type="button" className="header-action cart-btn" onClick={onOpenCart} aria-label="Shopping Cart">
      <CartIcon />
      <span>Shopping Cart</span>
      {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
    </button>
  );

  const wishlistLink = (
    <Link className="header-action wishlist-btn" href="/account/wishlist">
      <HeartIcon />
      <span>Wishlist</span>
    </Link>
  );

  if (!user) {
    return (
      <div className="nav-actions nav-account">
        {inquiryLink}
        {cartButton}
        {wishlistLink}
        <div
          className="account-dropdown"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <button
            type="button"
            className="header-action account-icon"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <PersonIcon />
            <span>Login</span>
          </button>
          {open && (
            <div className="account-menu guest-account-menu" role="menu">
              <Link className="account-menu-cta account-menu-primary" href="/login" role="menuitem" onClick={() => setOpen(false)}>
                Log In
              </Link>
              <Link className="account-menu-cta account-menu-secondary" href="/register" role="menuitem" onClick={() => setOpen(false)}>
                Create Account
              </Link>
              <div className="account-menu-links">
                <Link href="/account" role="menuitem" onClick={() => setOpen(false)}>Account Center</Link>
                <Link href="/account/orders" role="menuitem" onClick={() => setOpen(false)}>My Orders</Link>
                <Link href="/track" role="menuitem" onClick={() => setOpen(false)}>Track Order</Link>
                <Link href="/account/wishlist" role="menuitem" onClick={() => setOpen(false)}>Wishlist</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="nav-actions nav-account"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      {inquiryLink}
      {cartButton}
      {wishlistLink}
      <button
        type="button"
        className="header-action account-icon"
        aria-label={`Account menu for ${accountName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <PersonIcon />
        <span>{accountName}</span>
      </button>
      {open && (
        <div className="account-menu" role="menu" onMouseLeave={() => setOpen(false)}>
          <Link href="/account" onClick={() => setOpen(false)}>Dashboard</Link>
          <Link href="/account/orders" onClick={() => setOpen(false)}>Orders</Link>
          <Link href="/account/wishlist" onClick={() => setOpen(false)}>Wishlist</Link>
          <Link href="/account/addresses" onClick={() => setOpen(false)}>Addresses</Link>
          <Link href="/account/notifications" onClick={() => setOpen(false)}>Notifications</Link>
          <Link href="/business" onClick={() => setOpen(false)}>Business portal</Link>
          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await logout();
              router.push("/");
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
  const [brandsOpen, setBrandsOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    // CSS hides the mobile menu at >640px; close the drawer too so the
    // backdrop and body scroll lock are released on rotate/resize.
    const media = window.matchMedia("(min-width: 641px)");
    const onBreakpoint = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    const onChange = (event: MediaQueryListEvent) => onBreakpoint(event);
    if (media.matches) setMobileOpen(false);
    media.addEventListener("change", onChange);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      media.removeEventListener("change", onChange);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  // Reopen every footer section when the layout becomes desktop-width, so a
  // section collapsed on mobile is visible again without relying on `open`.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 769px)");
    const openAll = () => {
      if (!media.matches) return;
      document.querySelectorAll<HTMLDetailsElement>("details.footer-col").forEach((details) => {
        details.open = true;
      });
    };
    openAll();
    media.addEventListener("change", openAll);
    return () => media.removeEventListener("change", openAll);
  }, []);

  useEffect(() => {
    const query = search.trim();
    setSuggestions([]);
    if (query.length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api(`/api/products/suggestions?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then((body) => setSuggestions(body?.data ?? []))
        .catch(() => {
          if (!controller.signal.aborted) setSuggestions([]);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  useEffect(() => {
    if (!hasSession()) {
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
    const refreshCart = () => {
      if (!hasSession()) {
        setCartCount(0);
        return;
      }
      api("/api/cart")
        .then((body) => {
          const items = body?.data?.items ?? [];
          setCartCount(items.reduce((sum, item) => sum + item.quantity, 0));
        })
        .catch(() => undefined);
    };
    window.addEventListener(CART_EVENT, refreshCart);
    return () => window.removeEventListener(CART_EVENT, refreshCart);
  }, []);

  const [compareCount, setCompareCount] = useState(0);
  useEffect(() => {
    const syncCompare = () => {
      getCompareIds().then((ids) => setCompareCount(ids.length));
    };
    syncCompare();
    window.addEventListener(COMPARE_EVENT, syncCompare);
    return () => window.removeEventListener(COMPARE_EVENT, syncCompare);
  }, []);

  const submitSearch = (event) => {
    event.preventDefault();
    setShowSuggestions(false);
    router.push(`/products?q=${encodeURIComponent(search)}`);
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 240);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const goToProduct = (productId) => {
    setShowSuggestions(false);
    setSearch("");
    router.push(`/products/${productId}`);
  };

  const closeAllDropdowns = () => {
    setMenuOpen(false);
    setBrandsOpen(false);
    setServicesOpen(false);
    setSolutionsOpen(false);
  };

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="container topbar-inner">
          <span className="fx-rate">Nationwide delivery in 2–5 business days</span>
          <nav>
            <Link href="/track">Track order</Link>
            <Link href="/support">Contact us</Link>
            <a href="https://wa.me/2347048797073" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a href="tel:+2347048797073">+234 704 879 7073</a>
            <Link href="/quote">Request a quote</Link>
          </nav>
        </div>
      </header>

      {/* The scroll-triggered sticky header takes over past 240px, so the
          full nav must stop sticking to avoid both rendering on top of
          each other at the same position. */}
      <nav className={`main-nav${scrolled ? " nav-suppressed" : ""}`}>
        <div className="container nav-top">
          <Link className="brand" href="/" aria-label="Digimart home">
            <img className="brand-logo" src="/digimart-logo.png" alt="Digimart — Your Digital Store" />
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
          <div className="mobile-menu-wrap">
            <div className="drawer-backdrop" onClick={() => setMobileOpen(false)} />
            {/* Closes on navigation (link clicks, search submit) or dismissal
                only — not on every tap inside, so the search field and the
                category expanders stay usable. */}
            <nav
              className="mobile-menu"
              aria-label="Mobile menu"
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("a")) setMobileOpen(false);
              }}
            >
              <div className="mobile-menu-head">
                <strong>Menu</strong>
                <button type="button" className="drawer-close" aria-label="Close menu" onClick={() => setMobileOpen(false)}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <line x1="5" y1="5" x2="19" y2="19" />
                    <line x1="19" y1="5" x2="5" y2="19" />
                  </svg>
                </button>
              </div>
              <div className="mobile-menu-body">
                <form
                  className="search mobile-search"
                  onSubmit={(event) => {
                    submitSearch(event);
                    setMobileOpen(false);
                  }}
                >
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
                <MobileCategories />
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
                {user ? (
                  <Link href="/account">My account</Link>
                ) : (
                  <Link href="/register" className="mobile-signup">Create account</Link>
                )}
                <Link href="/products">Products</Link>
                <Link href="/products?availability=in_stock">Promotions</Link>
                <Link href="/account/wishlist">Wishlist</Link>
                <Link href="/quote">Request a quote</Link>
                <Link href="/track">Track order</Link>
                <Link href="/support">Support</Link>
                <Link href="/faq">Help &amp; FAQ</Link>
                <Link href="/business">Business portal</Link>
                <Link href="/contact">About Us</Link>
              </div>
            </nav>
          </div>
        )}
        <div className="container nav-menu">
          <button
            type="button"
            className={menuOpen ? "menu-item open" : "menu-item"}
            onClick={() => setMenuOpen(!menuOpen)}
            onMouseEnter={() => { setMenuOpen(true); setBrandsOpen(false); setServicesOpen(false); setSolutionsOpen(false); }}
            aria-expanded={menuOpen}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
            Products
          </button>
          <div
            className="brands-nav"
            onMouseEnter={() => { setBrandsOpen(true); setMenuOpen(false); setServicesOpen(false); setSolutionsOpen(false); }}
          >
            <Link className="menu-item" href="/products">Brands</Link>
          </div>
          <div
            className="services-nav"
            onMouseEnter={() => { setServicesOpen(true); setMenuOpen(false); setBrandsOpen(false); setSolutionsOpen(false); }}
          >
            <Link className="menu-item" href="/support">Services</Link>
          </div>
          <div
            className="solutions-nav"
            onMouseEnter={() => { setSolutionsOpen(true); setMenuOpen(false); setBrandsOpen(false); setServicesOpen(false); }}
          >
            <Link className="menu-item" href="/business">Solutions</Link>
          </div>
          <Link className="menu-item" href="/products?availability=in_stock" onMouseEnter={closeAllDropdowns}>Promotions</Link>
          <Link className="menu-item" href="/quote" onMouseEnter={closeAllDropdowns}>Partners</Link>
          <Link className="menu-item" href="/contact" onMouseEnter={closeAllDropdowns}>About Us</Link>
        </div>
        {menuOpen && (
          <div
            className="mega-wrap"
            onClick={() => setMenuOpen(false)}
            onMouseLeave={() => setMenuOpen(false)}
          >
            <ProductsMegaMenu />
          </div>
        )}
        {brandsOpen && (
          <div
            className="mega-wrap"
            onClick={() => setBrandsOpen(false)}
            onMouseLeave={() => setBrandsOpen(false)}
          >
            <BrandsDropdown />
          </div>
        )}
        {servicesOpen && (
          <div
            className="mega-wrap"
            onClick={() => setServicesOpen(false)}
            onMouseLeave={() => setServicesOpen(false)}
          >
            <ServicesDropdown />
          </div>
        )}
        {solutionsOpen && (
          <div
            className="mega-wrap"
            onClick={() => setSolutionsOpen(false)}
            onMouseLeave={() => setSolutionsOpen(false)}
          >
            <SolutionsDropdown />
          </div>
        )}
      </nav>

      <main id="main">{children}</main>

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} onCountChange={setCartCount} />

      <Footer />

      {scrolled && (
        <StickyHeader
          search={search}
          setSearch={setSearch}
          submitSearch={submitSearch}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
        />
      )}



      {compareCount > 0 && (
        <div className="compare-tray">
          <Link href="/compare">Compare ({compareCount})</Link>
          <button type="button" onClick={() => clearCompare()} aria-label="Clear comparison list">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="5" y1="5" x2="19" y2="19" />
              <line x1="19" y1="5" x2="5" y2="19" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}


function MobileCategories() {
  const [categories, setCategories] = useState<any[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    api("/api/categories")
      .then((body) => setCategories(body?.data ?? []))
      .catch(() => setCategories([]));
  }, []);

  const tops = categories.filter((category) => !category.parentId);

  return (
    <div className="mobile-cats">
      {tops.map((category) => {
        const children = categories.filter((child) => child.parentId === category.id);
        const open = openId === category.id;
        if (children.length === 0) {
          return (
            <Link key={category.id} className="mobile-cat-head" href={`/categories/${category.slug}`}>
              {category.name}
            </Link>
          );
        }
        return (
          <div key={category.id} className="mobile-cat">
            <button
              type="button"
              className="mobile-cat-head"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : category.id)}
            >
              {category.name}
              <svg
                className={open ? "acc-chevron open" : "acc-chevron"}
                width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {open && (
              <div className="mobile-cat-body">
                <Link href={`/categories/${category.slug}`}>All {category.name}</Link>
                {children.map((child) => (
                  <Link key={child.id} href={`/categories/${child.slug}`}>{child.name}</Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}


function ProductsMegaMenu() {
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState(null);
  const [products, setProducts] = useState([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    api("/api/categories")
      .then((body) => setCategories(body?.data ?? []))
      .catch(() => undefined);
    api("/api/products/search?pageSize=24&sort=newest")
      .then((body) => setProducts(body?.data ?? []))
      .catch(() => undefined);
  }, []);

  // Brands relevant to the hovered category: only brands with products in
  // that category (sub-categories included), most products first.
  const tops = categories
    .filter((category) => !category.parentId)
    .filter((category) => {
      const children = categories.filter((child) => child.parentId === category.id);
      const direct = Number(category.productCount ?? 0);
      const inChildren = children.reduce(
        (sum, child) => sum + Number(child.productCount ?? 0),
        0,
      );
      return children.length > 0 || direct + inChildren > 0;
    });
  const current = tops[active] ?? null;
  const currentId = current?.id ?? "";
  const children = current
    ? categories.filter((category) => category.parentId === current.id)
    : [];
  const hotModels = products.slice(0, 5);

  useEffect(() => {
    let cancelled = false;
    setBrands(null);
    const url = currentId ? `/api/brands?categoryId=${currentId}` : "/api/brands";
    api(url)
      .then((body) => {
        if (!cancelled) setBrands((body?.data ?? []).slice(0, 12));
      })
      .catch(() => {
        if (!cancelled) setBrands([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentId]);

  return (
    <div className="cat-drawer mega-menu">
      <div className="mega-col expert-col">
        <h4>All Categories</h4>
        {tops.length === 0 && <p className="mega-empty">Loading categories...</p>}
        {tops.map((category, index) => (
          <button
            key={category.id}
            type="button"
            className={index === active ? "cat-item active" : "cat-item"}
            onMouseEnter={() => setActive(index)}
            onClick={() => setActive(index)}
            aria-expanded={index === active}
          >
            {category.name}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <polyline points="9 5 16 12 9 19" />
            </svg>
          </button>
        ))}
        <div className="mega-foot">
          <Link href="/products">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            All Product
          </Link>
          <Link href="/products?sort=price_asc">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="14" y2="18" />
            </svg>
            Global Price List
          </Link>
        </div>
      </div>
      <div className="mega-col">
        <h4>By Brands{current ? ` in ${current.name}` : ""}</h4>
        {brands === null && <p className="mega-empty">Loading brands...</p>}
        {Array.isArray(brands) && brands.map((brand) => (
          <Link key={brand.id} href={`/brands/${brand.slug}`}>
            {brand.name}
            {Boolean(brand.productCount) && <span className="mega-count"> ({brand.productCount})</span>}
          </Link>
        ))}
        {Array.isArray(brands) && brands.length === 0 && <p className="mega-empty">No brands yet.</p>}
      </div>
      <div className="mega-col">
        <h4>By Categories</h4>
        {current ? (
          <>
            <Link className="mega-all" href={`/categories/${current.slug}`}>All {current.name}</Link>
            {children.map((category) => (
              <Link key={category.id} href={`/categories/${category.slug}`}>{category.name}</Link>
            ))}
            {children.length === 0 && <p className="mega-empty">No sub-categories yet.</p>}
          </>
        ) : null}
      </div>
      <div className="mega-col mega-side">
        <h4>Hot Models:</h4>
        {hotModels.length > 0
          ? hotModels.map((product) => (
              <Link key={product.id} href={`/products/${product.id}`}>{product.name}</Link>
            ))
          : <p className="mega-empty">No hot models yet.</p>}
      </div>
    </div>
  );
}


function BrandsDropdown() {
  return (
    <div className="cat-drawer brands-menu">
      <div className="container">
        <h2>Top Brands</h2>
        <p>Select featured brands to meet your business needs.</p>
        <div className="brand-grid">
          {TOP_BRANDS.map((brand) => (
            <Link key={brand.name} className="brand-cell" href={`/brands/${brandSlug(brand.name)}`}>
              {brand.logo ? <img src={brand.logo} alt={brand.name} loading="lazy" /> : brand.name}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function ServicesDropdown() {
  return (
    <div className="cat-drawer services-menu">
      <div className="container">
        <h2>Services and Supports</h2>
        <p className="services-sub">Try professional and convenient services of Digital Hub NG to push your projects into success.</p>
        <div className="services-body">
          <div className="services-col">
            <h4>Professional DH Services</h4>
            <span>DHCare Customer Services</span>
            <span>Free CCIE Support</span>
            <span>How to Pay</span>
            <span>Shipping &amp; Delivery</span>
            <span>Warranty Policy</span>
            <h4 className="mega-gap">Events &amp; Help</h4>
            <span>FAQ &amp; Help Center</span>
          </div>
          <div className="services-col">
            <h4>Product Tools</h4>
            <span>Cisco GPL Download</span>
            <span>Global Price List tool</span>
            <span>Configuration Tools</span>
            <span>Real-Time Inventory List</span>
            <span>EOL &amp; EOSL Checker</span>
            <h4 className="mega-gap">Free Sources</h4>
            <span>Datasheet Download</span>
            <span>EoS &amp; EoL Products</span>
            <span>Free White Paper Download</span>
            <span>Case Studies</span>
          </div>
          <div className="services-promo">
            <strong>Expert Team Support</strong>
            <span>Free Support for Members</span>
            <span>7*24 Online Service</span>
            <span className="services-cta">Project Inquiry</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const SOLUTIONS = [
  {
    name: "Enterprise Networking",
    blurb: "Campus, branch, wired and wireless network solutions.",
    cards: [
      { title: "Solving Warehouse WiFi Coverage and Uptime Issues", desc: "Design reliable warehouse WiFi coverage and uptime with WiFi 6 access points and industrial wireless gear." },
      { title: "Smarter Campus Access Layer Upgrade with WiFi 6 and PoE", desc: "Plan a smarter campus network upgrade with WiFi 6 access points, PoE switching and Aruba options." },
      { title: "How SMBs Build a Secure Network for Hybrid Work", desc: "Learn how SMBs design a secure hybrid work network using SD-WAN, secure WiFi 6 and PoE access switches." },
    ],
  },
  {
    name: "Firewall and Security",
    blurb: "Perimeter, edge and internal network security solutions.",
    cards: [
      { title: "Branch Firewall Consolidation", desc: "Replace stacked branch appliances with a single next-generation firewall." },
      { title: "Zero Trust for Hybrid Teams", desc: "Segment access for remote and office staff with identity-based policies." },
      { title: "Ransomware Containment Playbook", desc: "Detect and contain lateral movement with segmented firewalls." },
    ],
  },
  {
    name: "Fiber Access",
    blurb: "FTTH, FTTB and optical access network deployments.",
    cards: [
      { title: "GPON Rollout for Estates", desc: "Plan GPON OLT and ONT placement for residential estates." },
      { title: "FTTB Upgrades for Hotels", desc: "Modernise hotel networks with optical distribution and PoE." },
      { title: "Rural Fiber Backhaul", desc: "Extend broadband reach with optical transmission links." },
    ],
  },
  {
    name: "Data Center Networking",
    blurb: "Spine-leaf, storage and compute fabric solutions.",
    cards: [
      { title: "Spine-Leaf Fabric Design", desc: "Build predictable east-west fabrics with 25/100G switches." },
      { title: "Storage Network Modernisation", desc: "Prepare SAN and NAS traffic for NVMe workloads." },
      { title: "Cabling and Airflow Planning", desc: "Organise data center cabling for cooling and uptime." },
    ],
  },
  {
    name: "AI Computing and Cloud",
    blurb: "GPU compute, AI clusters and cloud connectivity.",
    cards: [
      { title: "AI Cluster Networking", desc: "Connect GPU nodes with lossless RoCE fabrics." },
      { title: "Private Cloud On-Ramp", desc: "Link on-prem virtualisation to public cloud reliably." },
      { title: "Inference at the Edge", desc: "Deploy compact GPU nodes close to your users." },
    ],
  },
  {
    name: "Network Infrastructure",
    blurb: "Power, cabling, racks and network management.",
    cards: [
      { title: "Structured Cabling Refresh", desc: "Standardise copper and fiber plant across floors." },
      { title: "Rack and Power Planning", desc: "Size racks, PDUs and UPS capacity for growth." },
      { title: "Central Network Management", desc: "Monitor switches, APs and firewalls from one console." },
    ],
  },
];

function SolutionsDropdown() {
  const [active, setActive] = useState(0);
  const solution = SOLUTIONS[active];
  return (
    <div className="cat-drawer solutions-menu">
      <div className="container solutions-layout">
        <div className="solutions-side">
          {SOLUTIONS.map((item, index) => (
            <button
              key={item.name}
              type="button"
              className={index === active ? "solutions-side-item active" : "solutions-side-item"}
              onMouseEnter={() => setActive(index)}
              onClick={() => setActive(index)}
            >
              {item.name}
            </button>
          ))}
          <Link className="solutions-hub" href="/business">Solution Hub &gt;&gt;</Link>
        </div>
        <div className="solutions-main">
          <h3>{solution.name}</h3>
          <p className="solutions-blurb">{solution.blurb}</p>
          <Link className="solutions-browse" href="/products">Browse All</Link>
          <div className="solutions-cards">
            {solution.cards.map((card) => (
              <div key={card.title} className="solution-card">
                <div className="solution-thumb" />
                <strong>{card.title}</strong>
                <p>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StickyHeader({ search, setSearch, submitSearch, cartCount, onOpenCart }) {
  const [categories, setCategories] = useState([]);
  const [catsOpen, setCatsOpen] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    api("/api/categories")
      .then((body) => setCategories((body?.data ?? []).filter((category) => !category.parentId)))
      .catch(() => undefined);
  }, []);

  return (
    <div className="sticky-nav">
      <div className="container sticky-inner">
        <div className="sticky-cats-wrap" onMouseLeave={() => setCatsOpen(false)}>
          <button
            type="button"
            className="sticky-cats-btn"
            aria-expanded={catsOpen}
            onMouseEnter={() => setCatsOpen(true)}
            onClick={() => setCatsOpen(!catsOpen)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
            Shop By Categories
          </button>
          {catsOpen && (
            <div className="sticky-cats-panel">
              {categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/products?categoryId=${category.id}`}
                  onClick={() => setCatsOpen(false)}
                >
                  {category.name}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <polyline points="9 5 16 12 9 19" />
                  </svg>
                </Link>
              ))}
            </div>
          )}
        </div>
        <form className="search sticky-search" onSubmit={submitSearch}>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="I'm looking for..."
            aria-label="Search products"
          />
          <button type="submit" aria-label="Search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" />
            </svg>
          </button>
        </form>
        <div className="sticky-actions">
          <Link className="sticky-action" href="/quote">
            <InquiryIcon />
            <span className="sticky-label">Inquiry</span>
          </Link>
          <button type="button" className="sticky-action" onClick={onOpenCart}>
            <CartIcon />
            <span className="sticky-label">Shopping Cart</span>
            {cartCount > 0 && <span className="sticky-badge">{cartCount}</span>}
          </button>
          <Link className="sticky-action" href="/account/wishlist" aria-label="Wishlist">
            <HeartIcon />
            <span className="sticky-label">Wishlist</span>
          </Link>
          {user ? (
            <Link className="sticky-action" href="/account" aria-label="Account">
              <PersonIcon />
              <span className="sticky-label">Account</span>
            </Link>
          ) : (
            <Link className="sticky-action" href="/register" aria-label="Create account">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="10" cy="8" r="4" />
                <path d="M3 21c0-4 3.4-6.5 7-6.5" />
                <line x1="19" y1="8" x2="19" y2="16" />
                <line x1="15" y1="12" x2="23" y2="12" />
              </svg>
              <span className="sticky-label">Sign Up</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Footer() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    api("/api/categories")
      .then((body) =>
        setCategories((body?.data ?? []).filter((category) => !category.parentId).slice(0, 8)))
      .catch(() => undefined);
  }, []);
  return (
    <footer id="support">
      <div className="container footer-grid">
        <div>
          <Link className="brand footer-brand" href="/" aria-label="Digimart home">
            <img className="brand-logo footer-logo" src="/digimart-logo-dark.png" alt="Digimart — Your Digital Store" />
          </Link>
          <p>Enterprise IT hardware, procurement and support.</p>
          <p className="footer-contact">
            <a href="mailto:support@digimart.ng">support@digimart.ng</a>
            <br />
            <a href="tel:+2347048797073">+234 704 879 7073</a>
            <br />
            <span>Lagos, Nigeria</span>
          </p>
        </div>
        <details className="footer-col" data-footer-col open>
          <summary><h3>Categories</h3></summary>
          {categories.map((category) => (
            <Link key={category.id} href={`/categories/${category.slug}`}>{category.name}</Link>
          ))}
        </details>
        <details className="footer-col" data-footer-col open>
          <summary><h3>Shop</h3></summary>
          <Link href="/products">All products</Link>
          <Link href="/products?availability=in_stock">In stock</Link>
          <Link href="/brands">Brands</Link>
          <Link href="/quote">Request a quote</Link>
        </details>
        <details className="footer-col" data-footer-col open>
          <summary><h3>Support</h3></summary>
          <Link href="/support">Contact us</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/pages/returns">Returns</Link>
        </details>
        <details className="footer-col" data-footer-col open>
          <summary><h3>Newsletter</h3></summary>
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
        </details>
      </div>
      <div className="container footer-bottom">
        <div className="payment-icons" aria-label="Accepted payments">
          <span className="pay-badge">Paystack</span>
          <span className="pay-badge">Visa</span>
          <span className="pay-badge">Mastercard</span>
          <span className="pay-badge">Verve</span>
          <span className="pay-badge">Bank transfer</span>
        </div>
        <div className="footer-social" aria-label="Social links">
          <a href="https://wa.me/2347048797073" aria-label="WhatsApp">WhatsApp</a>
          <a href="https://facebook.com" aria-label="Facebook">Facebook</a>
          <a href="https://instagram.com" aria-label="Instagram">Instagram</a>
          <a href="https://x.com" aria-label="X">X</a>
          <a href="https://linkedin.com" aria-label="LinkedIn">LinkedIn</a>
        </div>
        <small className="footer-copy">&copy; {new Date().getFullYear()} Digimart. All rights reserved.</small>
      </div>
    </footer>
  );
}
