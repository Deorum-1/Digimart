import { useState } from "react";
import Link from "next/link";
import { api, formatNaira } from "@/lib/api";
import { ErrorNote, StatusPill } from "@/components/ui";

const TIMELINE = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];

export default function TrackOrder() {
  const [number, setNumber] = useState("");
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: any) => {
    event.preventDefault();
    setError("");
    setOrder(null);
    setLoading(true);
    try {
      const body = await api(`/api/orders/track?number=${encodeURIComponent(number.trim())}`);
      setOrder(body?.data ?? null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const stageIndex = order ? TIMELINE.indexOf(String(order.status ?? "").toUpperCase()) : -1;
  const visibleStage = stageIndex >= 0 ? stageIndex : order ? 1 : -1;

  return (
    <main className="container section narrow">
      <h1>Track your order</h1>
      <p className="muted">Enter the order number from your confirmation email, e.g. DM-1700000000-A1B2C3D4.</p>

      <form className="panel block" onSubmit={submit}>
        <label className="field">
          <span>Order number</span>
          <input
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            placeholder="DM-…"
            required
          />
        </label>
        <button className="button primary" type="submit" disabled={loading}>
          {loading ? "Checking…" : "Track order"}
        </button>
      </form>

      <ErrorNote error={error} />

      {order && (
        <div className="panel block">
          <div className="row-between">
            <div>
              <h2 className="track-title">{order.orderNumber}</h2>
              <p className="muted">
                Placed {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "recently"}
                {order.shippingCity ? ` · Shipping to ${order.shippingCity}, ${order.shippingState}` : ""}
              </p>
            </div>
            <StatusPill status={order.status} />
          </div>

          <ol className="track-steps">
            {TIMELINE.map((stage, index) => (
              <li key={stage} className={index <= visibleStage ? "done" : ""}>
                {stage.charAt(0) + stage.slice(1).toLowerCase()}
              </li>
            ))}
          </ol>

          {order.shipments?.length > 0 ? (
            <ul className="track-shipments">
              {order.shipments.map((shipment: any, index: number) => (
                <li key={index}>
                  <strong>{shipment.status}</strong>
                  {shipment.carrier && <span className="muted"> · {shipment.carrier}</span>}
                  {shipment.trackingNumber && <span className="muted"> · Tracking {shipment.trackingNumber}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No shipment has been dispatched for this order yet.</p>
          )}

          <table className="cart-table">
            <thead>
              <tr><th>Item</th><th>Qty</th><th>Price</th></tr>
            </thead>
            <tbody>
              {order.items.map((item: any, index: number) => (
                <tr key={index}>
                  <td>{item.productName}</td>
                  <td>{item.quantity}</td>
                  <td>{formatNaira(item.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="track-total">Order total <strong>{formatNaira(order.totalAmount)}</strong></p>

          <Link className="ghost-link" href="/account/orders">Sign in to see all your orders</Link>
        </div>
      )}
    </main>
  );
}
