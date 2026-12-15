import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "../lib/auth";
import { api, getToken } from "../lib/api";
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

function AccountMenu({ cartCount, onOpenCart }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const cartButton = (
    <button type="button" className="cart-btn icon-btn" onClick={onOpenCart} aria-label="Cart">
      <CartIcon />
      {cartCount > 0 && <span>{cartCount}</span>}
    </button>
  );

  const wishlistLink = (
    <Link className="cart-btn icon-btn wishlist-btn" href="/account/wishlist" aria-label="Wishlist">
      <HeartIcon />
    </Link>
  );

  if (!user) {
    return (
      <div className="nav-actions">
        {wishlistLink}
        {cartButton}
        <Link className="signup-link" href="/register">Create account</Link>
        <Link className="icon-btn" href="/login" aria-label="Sign in">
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
    const refreshCart = () => {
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
      <header className="topbar">
        <div className="container topbar-inner">
          <span className="fx-rate">Secure enterprise delivery across Nigeria</span>
          <nav>
            <Link href="/track">Track order</Link>
            <Link href="/support">Support</Link>
            <Link href="/quote">Request a quote</Link>
            <Link href="/business">Business account</Link>
          </nav>
        </div>
      </header>

      <nav className="main-nav">
        <div className="container nav-top">
          <Link className="brand" href="/" aria-label="Digital Hub NG home">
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
            <Link href="/products">Products</Link>
            <Link href="/products?availability=in_stock">Promotions</Link>
            <Link href="/account/wishlist">Wishlist</Link>
            <Link href="/quote">Request a quote</Link>
            <Link href="/track">Track order</Link>
            <Link href="/support">Support</Link>
            <Link href="/faq">Help &amp; FAQ</Link>
            <Link href="/business">Business portal</Link>
            <Link href="/contact">About Us</Link>
          </nav>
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

      <CategoryBar />

      {children}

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

const CATEGORY_MENU = [
  {
    name: "Routers",
    brands: ["Cisco Routers", "Huawei Routers", "HPE Routers", "ZTE Routers", "Nokia Routers"],
    cats: ["Service Provider Edge Routers", "WAN Aggregation and Internet Edge Routers", "Core and Distribution Routers", "Branch Routers", "Enterprise Integrated Branch Routers", "Small Business Routers"],
    hot: ["Cisco 1941/K9", "Cisco 2911/K9", "Cisco 3925/K9", "Cisco 4331/K9", "Huawei AR6120"],
  },
  {
    name: "Switches",
    brands: ["Cisco Switches", "Huawei Switches", "HPE Switches", "Arista Switches", "Juniper Switches"],
    cats: ["Access Switches", "Core and Distribution Switches", "Data Center Switches", "Convergence Switches", "Stackable Switches", "Managed Switches"],
    hot: ["Cisco Catalyst 2960X-24TS-L", "Cisco Catalyst 9200L-24P-4G", "Cisco Catalyst 9300-24P-A", "Cisco Nexus 93180YC-EX", "Huawei S5735-L24P4X-A"],
  },
  {
    name: "Firewalls",
    brands: ["Cisco Firewalls", "Palo Alto Firewalls", "Fortinet Firewalls", "Hillstone Firewalls", "Huawei Firewalls"],
    cats: ["Next-Generation Firewalls", "Firewall Appliances", "Firewall Modules & Cards", "Firewall Licences"],
    hot: ["Cisco ASA5516-X", "Cisco ASA5525-X", "Cisco FTD 1120", "Palo Alto PA-415", "FortiGate 100F"],
  },
  {
    name: "Wireless",
    brands: ["Cisco Access Points", "Huawei Access Points", "Aruba Access Points", "Ruckus Access Points", "Ubiquiti Access Points"],
    cats: ["Access Points", "Wireless Controllers", "WLAN Modules", "Antennas & Accessories"],
    hot: ["Cisco AIR-AP2802I-B-K9", "Cisco C9130AXI-B", "Huawei AP7060DN", "Aruba AP-325", "Ruckus R510"],
  },
  {
    name: "AI Computing",
    brands: ["NVIDIA", "Supermicro", "Dell", "Lenovo", "HPE"],
    cats: ["AI Servers", "GPU Servers", "AI Accelerators", "Rack Systems", "AI Workstations"],
    hot: ["NVIDIA A100 80GB", "NVIDIA H100 SXM", "NVIDIA L40S", "Supermicro GPU Server", "Dell Precision 7960"],
  },
  {
    name: "Unified Communications",
    brands: ["Cisco Unified Communications", "Huawei Unified Communication", "Polycom Unified Communications", "Alcatel-Lucent Unified Communications", "Fortinet Unified Communications"],
    cats: ["IP Phones", "Cisco 7800 IP Phone", "Cisco 8800 IP Phone", "Cisco 6800 IP Phone", "Huawei IP Phones", "UC Solutions", "Video Conferencing", "Network Management"],
    hot: ["Cisco 7811", "Cisco 7821", "Polycom G200-1080P", "Polycom G700-1080P", "Huawei eSpace 8950"],
  },
  {
    name: "Networking Accessories",
    brands: ["Cisco Modules & Cards", "Huawei Modules & Cards", "HPE Options", "Dell Options"],
    cats: ["SFP Transceivers", "SFP+ Transceivers", "QSFP+ Transceivers", "Network Modules", "Power Supplies", "Stacking Cables"],
    hot: ["Cisco GLC-SX-MM", "Cisco GLC-LH-SMD", "Cisco SFP-10G-SR", "Cisco SFP-10G-LR", "Cisco QSFP-40G-SR4"],
  },
  {
    name: "Servers",
    brands: ["Dell Servers", "HPE Servers", "Lenovo Servers", "Supermicro Servers", "Inspur Servers"],
    cats: ["Rack Servers", "Tower Servers", "Blade Servers", "GPU Servers", "Server Options"],
    hot: ["Dell PowerEdge R740", "Dell PowerEdge R750", "HPE ProLiant DL380 Gen10", "Lenovo ThinkSystem SR650", "Supermicro 1029U-TNRT"],
  },
  {
    name: "Storages",
    brands: ["Dell Storage", "HPE Storage", "NetApp Storage", "Lenovo Storage"],
    cats: ["Disk Arrays", "Network Attached Storage", "SAN Switches", "Backup Appliances"],
    hot: ["Dell PowerStore ME5024", "HPE MSA 2060", "NetApp FAS2750", "Dell PowerVault ME5084"],
  },
  {
    name: "Optical Access Network",
    brands: ["Huawei OLT", "ZTE OLT", "Nokia OLT"],
    cats: ["OLT", "ONU & ONT", "ODN", "Optical Splitters"],
    hot: ["Huawei MA5800-X7", "ZTE ZXA10 C320", "Huawei HG8245H", "ZTE F660"],
  },
  {
    name: "Optical Transmission Network",
    brands: ["Huawei OptiX", "ZTE OptiX", "Nokia Optical"],
    cats: ["OSN Platforms", "DWDM", "OTN", "Optical Amplifiers"],
    hot: ["Huawei OSN 1800 II", "Huawei OSN 9800", "ZTE ZXMP M720", "Huawei OSN 500"],
  },
  {
    name: "Video Surveillance",
    brands: ["Hikvision", "Dahua", "Huawei"],
    cats: ["IP Cameras", "Network Video Recorders", "Digital Video Recorders", "PTZ Cameras"],
    hot: ["Hikvision DS-2CD2143G2", "Dahua IPC-HDW2431", "Hikvision DS-7616NI", "Dahua NVR4216"],
  },
  {
    name: "Cyber Security",
    brands: ["Palo Alto", "Fortinet", "Hillstone", "Check Point", "Topsec"],
    cats: ["Next-Generation Firewalls", "Sandboxing", "SIEM", "Endpoint Security"],
    hot: ["Palo Alto PA-1420", "FortiGate 200F", "Hillstone E-series", "Check Point 6200"],
  },
  {
    name: "Data Protection",
    brands: ["Veeam", "Dell Data Protection", "HPE Data Protection"],
    cats: ["Backup Software", "Backup Appliances", "Disaster Recovery", "Data Platforms"],
    hot: ["Veeam Data Platform", "Dell DD9400", "HPE StoreOnce 3620"],
  },
];

function ProductsMegaMenu() {
  const [products, setProducts] = useState([]);
  const [banner, setBanner] = useState(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    api("/api/products/search?limit=100")
      .then((body) => setProducts(body?.data ?? []))
      .catch(() => undefined);
    api("/api/banners")
      .then((body) => setBanner((body?.data ?? [])[0] ?? null))
      .catch(() => undefined);
  }, []);

  const hotModels = products.slice(0, 5);
  const category = CATEGORY_MENU[active];

  return (
    <div className="cat-drawer mega-menu">
      <div className="mega-col expert-col">
        <h4>All Categories</h4>
        {CATEGORY_MENU.map((item, index) => (
          <button
            key={item.name}
            type="button"
            className={index === active ? "cat-item active" : "cat-item"}
            onMouseEnter={() => setActive(index)}
            onClick={() => setActive(index)}
            aria-expanded={index === active}
          >
            {item.name}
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
        <h4>By Brands</h4>
        {category.brands.map((name) => (
          <Link key={name} href={`/products?q=${encodeURIComponent(name)}`}>{name}</Link>
        ))}
      </div>
      <div className="mega-col">
        <h4>By Categories</h4>
        {category.cats.map((name) => (
          <Link key={name} href={`/products?q=${encodeURIComponent(name)}`}>{name}</Link>
        ))}
      </div>
      <div className="mega-col mega-side">
        {banner && (
          <Link className="mega-promo" href={banner.linkUrl || "/products"}>
            <strong>{banner.title}</strong>
            {banner.imageUrl && <img src={banner.imageUrl} alt={banner.title} loading="lazy" />}
          </Link>
        )}
        <h4>Hot Series of {category.name}:</h4>
        {category.hot.map((name) => (
          <Link key={name} href={`/products?q=${encodeURIComponent(name)}`}>{name}</Link>
        ))}
        <h4 className="mega-gap">Hot Models:</h4>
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
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" />
            </svg>
            <span className="sticky-label">Inquiry</span>
          </Link>
          <button type="button" className="sticky-action" onClick={onOpenCart}>
            <CartIcon />
            <span className="sticky-label">Shopping Cart</span>
            {cartCount > 0 && <span className="sticky-badge">{cartCount}</span>}
          </button>
          <Link className="sticky-action" href={user ? "/account" : "/login"}>
            <PersonIcon />
            <span className="sticky-label">{user ? "Account" : "Sign In"}</span>
          </Link>
        </div>
      </div>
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
            <Link href={`/categories/${category.slug}`} key={category.id}>
              {category.name}
            </Link>
          ))
        ) : (
          ["Switches", "Firewalls", "Servers", "Access Points", "Storage", "Cables"].map((name) => (
            <Link href={`/products?q=${encodeURIComponent(name)}`} key={name}>{name}</Link>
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
          <Link className="brand footer-brand" href="/" aria-label="Digital Hub NG home">
            <img className="brand-logo footer-logo" src="/digimart-logo.png" alt="Digital Hub NG — Your Digital Store" />
          </Link>
          <p>Enterprise IT hardware, procurement and support.</p>
        </div>
        <div>
          <h3>Shop</h3>
          <Link href="/products">All products</Link>
          <Link href="/products?availability=in_stock">In stock</Link>
          <Link href="/quote">Request a quote</Link>
        </div>
        <div>
          <h3>Support</h3>
          <Link href="/support">Contact us</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/pages/returns">Returns</Link>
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
