import { useEffect, useState } from "react";
import Link from "next/link";
import { api, formatNaira } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import RequireAuth from "@/components/RequireAuth";
import { Spinner, ErrorNote, StatusPill, ProductListRow } from "@/components/ui";

function Account() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [orders, setOrders] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api("/api/completion/customer/dashboard").catch(() => null),
      api("/api/orders").catch(() => null),
      api("/api/completion/recently-viewed").catch(() => null),
    ])
      .then(async ([dashBody, orderBody, viewedBody]: any[]) => {
        setDashboard(dashBody?.data ?? null);
        setOrders((orderBody?.data ?? []).slice(0, 5));
        const viewedItems = (viewedBody?.data ?? []).slice(0, 6);
        if (viewedItems.length > 0) {
          const details = await Promise.all(
            viewedItems.map((item: any) =>
              api(`/api/products/${item.productId}`).then((r: any) => r?.data ?? null).catch(() => null),
            ),
          );
          setRecentlyViewed(details.filter(Boolean));
        }
      })
      .catch((err: any) => setError(err.message));
  }, []);

  if (!dashboard && !error) {
    return <main className="container section"><Spinner /></main>;
  }

  return (
    <main className="container section">
      <span className="eyebrow">My account</span>
      <h1>Welcome back, {user?.firstName ?? "there"}</h1>
      <ErrorNote error={error} />

      <div className="stat-grid">
        {[
          ["Total orders", dashboard?.orderCount ?? orders.length],
          ["Open orders", dashboard?.openOrderCount ?? 0],
          ["Completed", dashboard?.completedOrderCount ?? 0],
          ["Total spend", formatNaira(dashboard?.spentAmount ?? dashboard?.totalSpent ?? 0)],
        ].map(([label, value]) => (
          <article className="stat-card" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </article>
        ))}
      </div>

      <div className="account-links">
        <Link className="panel link-panel" href="/account/orders">
          <strong>Orders</strong><span className="muted">Track and review purchases</span>
        </Link>
        <Link className="panel link-panel" href="/account/wishlist">
          <strong>Wishlist</strong><span className="muted">Products saved for later</span>
        </Link>
        <Link className="panel link-panel" href="/account/invoices">
          <strong>Invoices</strong><span className="muted">Downloadable billing records</span>
        </Link>
        <Link className="panel link-panel" href="/account/addresses">
          <strong>Addresses</strong><span className="muted">Delivery and billing locations</span>
        </Link>
        <Link className="panel link-panel" href="/account/profile">
          <strong>Profile &amp; security</strong><span className="muted">Details, password, preferences</span>
        </Link>
        <Link className="panel link-panel" href="/business">
          <strong>Business portal</strong><span className="muted">RFQs, team and quotations</span>
        </Link>
      </div>

      <section className="section">
        <div className="section-heading">
          <h2>Recent orders</h2>
          <Link href="/account/orders">View all</Link>
        </div>
        {orders.length === 0 ? (
          <p className="muted">No orders yet. <Link href="/products">Start shopping</Link>.</p>
        ) : (
          <table className="data-table">
            <thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {orders.map((order: any) => (
                <tr key={order.id}>
                  <td><Link href={`/account/orders/${order.id}`}>{order.orderNumber ?? order.id.slice(0, 8)}</Link></td>
                  <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                  <td>{formatNaira(order.totalAmount)}</td>
                  <td><StatusPill status={order.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {recentlyViewed.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <h2>Recently viewed</h2>
          </div>
          <div className="product-list">
            {recentlyViewed.map((product: any) => (
              <ProductListRow key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

export default function AccountPage() {
  return (
    <RequireAuth>
      <Account />
    </RequireAuth>

  );
}
