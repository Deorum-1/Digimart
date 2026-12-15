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
    brands: ["Cisco Routers", "Juniper Routers", "Huawei Routers", "H3C Routers", "Mikrotik Routers", "Ruijie Routers", "Ubiquiti Routers", "D-Link Routers"],
    cats: ["Service Provider Edge Routers", "WAN Aggregation and Internet Edge Routers", "Enterprise Integrated Branch Routers", "Small Business Routers", "Industrial Routers", "AR G3 Routers"],
    hot: ["Cisco 4000 ISR", "Cisco ASR 1000 Routers", "Cisco ASR 9000 Router", "Cisco 1900 ISR", "Cisco 2900 ISR"],
  },
  {
    name: "Switches",
    brands: ["Cisco Switches", "Huawei Switches", "Arista Switches", "Juniper Switches", "HPE Aruba Switches", "Alcatel-Lucent Switches", "Ruijie Switches", "Dell Switches"],
    cats: ["Access Switches", "Convergence Switches", "Data Center Switches", "Core and Distribution Switches", "SMB Switches", "Industrial Ethernet Switches", "Cisco Catalyst 9200 Series", "Cisco Catalyst 9300 Series", "Cisco Nexus Series"],
    hot: ["Cisco Catalyst 9200 Switches", "Cisco Catalyst 9300 Switches", "Cisco Nexus 9000 Switches", "Cisco Catalyst 2960 Switches", "Arista 7050X Series Switches"],
  },
  {
    name: "Firewalls",
    brands: ["Fortinet Firewalls", "Cisco Firewalls", "Huawei Firewalls", "SonicWall Firewalls", "Juniper Security", "Palo Alto Firewalls", "Check Point Firewalls", "Hillstone Firewalls"],
    cats: ["Cisco ASA 5500 Series", "Cisco Firepower 1000/2100/4100/7000/9300 Series", "FortiGate NGFW Entry-level", "FortiGate NGFW Middle-range", "FortiWeb Web Application Firewalls", "Juniper SRX Series", "Huawei NGFW", "Huawei DDoS Protection"],
    hot: ["Cisco ASA 5500 Series", "Cisco Firepower 2100 Series", "Cisco Firepower 9300 Series", "Fortinet FortiGate NGFW Entry Level Series", "Palo Alto PA 5200 Series"],
  },
  {
    name: "Wireless",
    brands: ["Cisco Access Points", "HPE Aruba Access Points", "Huawei Access Points", "Ruckus Access Points", "Fortinet Wireless", "Ubiquiti Access Points", "Extreme Wireless", "Mikrotik Wireless"],
    cats: ["Indoor Access Points", "Outdoor Access Points", "SMB Access Points", "WLAN Controllers", "Wireless Bridges", "AP Antennas"],
    hot: ["Cisco 2800 Access Points", "Cisco 3800 Access Points", "HPE Aruba 530 WiFi 6 Access Points", "Ruckus WiFi 6 Access Points", "Huawei AirEngine WiFi 6 Access Points"],
  },
  {
    name: "AI Computing",
    brands: ["NVIDIA", "Dell", "Huawei", "Supermicro", "xFusion", "Lenovo", "Inspur", "ASUS"],
    cats: ["AI Servers", "AI Accelerators", "AI Workstations", "GPU Servers", "Rack Systems"],
    hot: ["NVIDIA AI Solutions", "Inspur AI Solutions", "Dell Precision Workstation", "Dell Tower Workstation"],
  },
  {
    name: "Unified Communications",
    brands: ["Cisco Unified Communications", "Huawei Unified Communication", "Polycom Unified Communications", "Alcatel-Lucent Unified Communications", "Fortinet Unified Communications", "Avaya"],
    cats: ["IP Phones", "Cisco 7800 IP Phone", "Cisco 8800 IP Phone", "Cisco 6800 IP Phone", "Huawei IP Phones", "UC Solutions", "Video Conferencing", "Network Management"],
    hot: ["Cisco 7800 IP Phones", "Cisco 8800 IP Phones", "Cisco 6800 IP Phones", "Huawei IP Phones", "Polycom Unified Communications"],
  },
  {
    name: "Networking Accessories",
    brands: ["Cisco Modules & Cards", "Huawei Modules & Cards", "HPE Aruba Options", "Juniper Options", "NVIDIA Mellanox Options", "Dell Options"],
    cats: ["Optical Transceivers & Cables", "SFP Transceivers", "SFP+ Transceivers", "QSFP+ Transceivers", "Network Modules", "Networking Licenses", "Power Supplies"],
    hot: ["Cisco 100 Gigabit Optical Modules", "Cisco 40 Gigabit Optical Modules", "Cisco Catalyst 9000 Modules Cards", "Cisco Catalyst 9300 Switch Licenses", "Cisco Catalyst 9000 Power Supplies"],
  },
  {
    name: "Servers",
    brands: ["Dell Servers", "HPE Servers", "Lenovo Servers", "Supermicro Servers", "Inspur Servers", "xFusion Servers", "Huawei Servers", "Cisco Servers"],
    cats: ["Rack Servers", "Tower Servers", "Blade Servers", "GPU Servers", "Server Systems", "HPC Servers", "Server Processors", "Server Memories"],
    hot: ["Dell PowerEdge R740 Server", "Dell PowerEdge R740xd Server", "Dell PowerEdge R750 Servers", "HPE ProLiant DL360 Gen10 Servers", "HPE Apollo Servers"],
  },
  {
    name: "Storages",
    brands: ["Dell Storage", "HPE Storage", "Huawei Storage", "NetApp Storage", "Synology Storage", "QNAP Storage", "Lenovo Storage", "Kioxia Storage"],
    cats: ["DAS Storage", "NAS Storage", "SAN Storage", "Hybrid Flash Storage", "Storage Switches", "Storage Controllers", "Storage Licenses"],
    hot: ["HPE MSA Storages", "HPE Nimble Storages", "HPE 3PAR Storages", "HPE StoreOnce Storages", "HPE StoreVirtual Storages"],
  },
  {
    name: "Optical Access Network",
    brands: ["Huawei OLT", "ZTE OLT", "FiberHome OLT", "Cisco Catalyst PON"],
    cats: ["OLT", "ONU & ONT", "MDU", "ODN", "Optical Splitters", "GPON ONT"],
    hot: ["Huawei OLT", "Huawei ONT", "ZTE PON OLT", "ZTE PON ONT", "FiberHome OLT Series"],
  },
  {
    name: "Optical Transmission Network",
    brands: ["Huawei OptiX", "ZTE OptiX", "FiberHome Optical", "Cisco MSPP"],
    cats: ["Huawei MSTP", "Huawei WDM/OTN", "Huawei PTN", "ZTE OTN", "Optical Devices"],
    hot: ["Huawei OSN 9800", "Huawei OSN 1800", "Huawei OSN 500", "Huawei WDM OTN", "Huawei PTN"],
  },
  {
    name: "Video Surveillance",
    brands: ["Hikvision Video Surveillance", "Dahua Video Surveillance", "Huawei Video Surveillance"],
    cats: ["IP Cameras", "Network Video Recorders", "Digital Video Recorders", "PTZ Cameras", "Video Surveillance Accessories"],
    hot: ["4MP IP Cameras", "8MP IP Cameras", "16 Channel NVR", "32 Channel DVR", "8MP PTZ"],
  },
  {
    name: "Cyber Security",
    brands: ["Palo Alto", "Fortinet", "Hillstone", "Check Point", "Sophos", "WatchGuard", "MoreSec"],
    cats: ["Next-Generation Firewalls", "Sandboxing", "SIEM", "Endpoint Security", "Cloud Security", "Application Security"],
    hot: ["Palo Alto PA-1420", "FortiGate 200F", "Hillstone E-series", "Check Point 6200", "Sophos XGS 2100"],
  },
  {
    name: "Data Protection",
    brands: ["Veeam", "Dell Data Protection", "HPE Data Protection", "information2 Data Protection", "Synology"],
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
            <img className="brand-logo footer-logo" src="/digimart-logo-dark.png" alt="Digital Hub NG — Your Digital Store" />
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
