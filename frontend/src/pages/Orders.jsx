import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatNaira } from "../lib/api.js";
import { ErrorNote, Spinner, StatusPill, EmptyState } from "../components/ui.jsx";

export default function Orders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/orders")
      .then((body) => setOrders(body?.data ?? []))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main className="container section narrow">
      <h1>Your orders</h1>
      <ErrorNote error={error} />
      {orders === null ? <Spinner /> : orders.length === 0 ? (
        <EmptyState title="No orders yet" action={<Link className="button primary" to="/products">Shop products</Link>} />
      ) : (
        <table className="data-table">
          <thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{order.orderNumber ?? order.id.slice(0, 8)}</td>
                <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                <td>{formatNaira(order.totalAmount)}</td>
                <td><StatusPill status={order.status} /></td>
                <td><Link className="linklike" to={`/account/orders/${order.id}`}>Details</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
