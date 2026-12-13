import { useEffect } from "react";
import { Link } from "react-router-dom";

export default function NotFound() {
  useEffect(() => {
    document.title = "Page not found — Digital Hub NG";
  }, []);

  return (
    <main className="container section center-page">
      <h1>404</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <div className="notfound-actions">
        <Link className="button primary" to="/">Back to home</Link>
        <Link className="button" to="/products">Browse products</Link>
        <Link className="button" to="/contact">Contact support</Link>
      </div>
    </main>
  );
}
