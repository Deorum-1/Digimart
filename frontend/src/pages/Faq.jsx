import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { Spinner, ErrorNote } from "../components/ui.jsx";

export default function Faq() {
  const [faqs, setFaqs] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/storefront/faqs")
      .then((body) => setFaqs(body?.data ?? []))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main className="container section narrow">
      <span className="eyebrow">Help centre</span>
      <h1>Frequently asked questions</h1>
      <ErrorNote error={error} />
      {faqs === null ? <Spinner /> : (
        <div className="faq-list">
          {faqs.length === 0 && <p className="muted">No FAQ content has been published yet.</p>}
          {faqs.map((faq) => (
            <details key={faq.id} className="faq-item">
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      )}
      <p className="muted">Still need help? <Link to="/support">Open a support ticket</Link>.</p>
    </main>
  );
}
