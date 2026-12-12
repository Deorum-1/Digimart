import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, formatNaira } from "../lib/api.js";
import { ErrorNote, Spinner, StatusPill } from "../components/ui.jsx";

export default function OrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = () => {
    api(`/api/orders/${id}`)
      .then((body) => {
        const data = body?.data ?? {};
        setOrder(data.order ?? data);
        setItems(data.items ?? data.orderItems ?? []);
      })
      .catch((err) => setError(err.message));
  };

  useEffect(load, [id]);

  const cancel = async () => {
    setError("");
    try {
      await api(`/api/orders/${id}/cancel`, { method: "PATCH" });
      setNotice("Order cancelled.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!order && !error) {
    return <main className="container section"><Spinner /></main>;
  }

  const address = order?.shippingAddress ?? order?.addressSnapshot;

  return (
    <main className="container section narrow">
      <Link to="/account/orders" className="linklike">← All orders</Link>
      <h1>Order {order?.orderNumber ?? id.slice(0, 8)}</h1>
      <ErrorNote error={error} />
      {notice && <p className="success-note">{notice}</p>}

      {order && (
        <>
          <div className="panel">
            <p><StatusPill status={order.status} /> <small className="muted">Placed {new Date(order.createdAt).toLocaleString()}</small></p>
            {order.paymentStatus && <p className="muted">Payment: <StatusPill status={order.paymentStatus} /></p>}
            {address && (
              <p className="muted">
                Deliver to: {typeof address === "string" ? address : `${address.fullName ?? ""} ${address.street ?? ""}, ${address.city ?? ""}, ${address.state ?? ""}`}
              </p>
            )}
            {["PENDING", "PROCESSING", "PAID"].includes(order.status) && (
              <button type="button" className="linklike" onClick={cancel}>Cancel this order</button>
            )}
          </div>

          <table className="data-table">
            <thead><tr><th>Product</th><th>Unit price</th><th>Qty</th><th>Total</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.name ?? item.productName}</td>
                  <td>{formatNaira(item.unitPrice)}</td>
                  <td>{item.quantity}</td>
                  <td>{formatNaira(Number(item.unitPrice) * item.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="checkout-total">Order total <strong>{formatNaira(order.totalAmount)}</strong></p>
        </>
      )}
    </main>
  );
}
