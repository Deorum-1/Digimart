import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Spinner, StatusPill } from "../components/ui.jsx";

export default function PaymentResult() {
  const [params] = useSearchParams();
  const reference = params.get("reference") ?? params.get("trxref");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!reference) {
      setError("No payment reference was supplied.");
      return;
    }
    api("/api/payments/verify", { method: "POST", body: { reference } })
      .then((body) => setResult(body?.data ?? { status: "UNKNOWN" }))
      .catch((err) => setError(err.message));
  }, [reference]);

  return (
    <main className="container section narrow center-page">
      <h1>Payment status</h1>
      {!result && !error && <Spinner label="Verifying your payment..." />}
      {error && (
        <>
          <p className="error-note">{error}</p>
          <Link className="button secondary" to="/account/orders">View your orders</Link>
        </>
      )}
      {result && (
        <div className="panel">
          <p><StatusPill status={result.status ?? "PENDING"} /></p>
          <p className="muted">Reference: {result.reference ?? reference}</p>
          {result.status === "SUCCESS" ? (
            <p>Thank you. Your payment was confirmed and your order is being processed.</p>
          ) : (
            <p>Your payment is {String(result.status ?? "pending").toLowerCase()}. We will update your order as soon as it is confirmed.</p>
          )}
          <div className="row-actions">
            <Link className="button primary" to="/account/orders">View orders</Link>
            <Link className="button secondary" to="/products">Continue shopping</Link>
          </div>
        </div>
      )}
    </main>
  );
}
