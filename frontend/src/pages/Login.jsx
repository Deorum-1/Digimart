import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { ErrorNote, Field } from "../components/ui.jsx";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      navigate(location.state?.from ?? "/account");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="container section narrow auth-page">
      <h1>Sign in</h1>
      <p className="muted">Access your orders, quotations and business account.</p>
      <form onSubmit={submit} className="panel">
        <Field label="Email">
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Password">
          <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <ErrorNote error={error} />
        <button className="button primary wide" type="submit" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <div className="row-between">
          <Link to="/forgot-password" className="linklike">Forgot password?</Link>
          <Link to="/register" className="linklike">Create an account</Link>
        </div>
      </form>
    </main>
  );
}
