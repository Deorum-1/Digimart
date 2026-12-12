import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatNaira } from "../lib/api.js";
import { ErrorNote, Spinner, StatusPill, EmptyState } from "../components/ui.jsx";

export default function Invoices() {
  const [invoices, setInvoices] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/completion/invoices")
      .then((body) => setInvoices(body?.data ?? []))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main className="container section narrow">
      <h1>Invoices</h1>
      <ErrorNote error={error} />
      {invoices === null ? <Spinner /> : invoices.length === 0 ? (
        <EmptyState
          title="No invoices yet"
          body="Invoices are issued automatically for your orders."
          action={<Link className="button primary" to="/account/orders">View orders</Link>}
        />
      ) : (
        <table className="data-table">
          <thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td>{invoice.invoiceNumber ?? invoice.id.slice(0, 8)}</td>
                <td>{invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString() : "—"}</td>
                <td>{invoice.dueAt ? new Date(invoice.dueAt).toLocaleDateString() : "—"}</td>
                <td>{formatNaira(invoice.totalAmount)}</td>
                <td><StatusPill status={invoice.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
