import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { ErrorNote, Field, SuccessNote } from "../components/ui.jsx";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await api("/api/auth/forgot-password", { method: "POST", body: { email } });
      setSent(true);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="container section narrow auth-page">
      <h1>Forgot password</h1>
      <form onSubmit={submit} className="panel">
        <Field label="Account email">
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <ErrorNote error={error} />
        {sent && (
          <SuccessNote>
            If an account exists for that email, a reset link has been sent. Check your inbox.
          </SuccessNote>
        )}
        <button className="button primary wide" type="submit">Send reset link</button>
        <p className="muted"><Link to="/login">Back to sign in</Link></p>
      </form>
    </main>
  );
}
