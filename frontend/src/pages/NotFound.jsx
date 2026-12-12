import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <main className="container section center-page">
      <h1>404</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <Link className="button primary" to="/">Back to home</Link>
    </main>
  );
}
