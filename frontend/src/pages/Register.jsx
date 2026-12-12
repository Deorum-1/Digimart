import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { ErrorNote, Field } from "../components/ui.jsx";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: "", lastName: "", email: "", phone: "", password: "", confirm: "",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (form.password !== form.confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await register({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
      });
      setNotice("Account created. Please sign in — check your inbox to verify your email.");
      setTimeout(() => navigate("/login"), 1500);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="container section narrow auth-page">
      <h1>Create your account</h1>
      <p className="muted">Shop individually or set up a business account later.</p>
      <form onSubmit={submit} className="panel">
        <div className="field-row">
          <Field label="First name">
            <input required value={form.firstName} onChange={update("firstName")} />
          </Field>
          <Field label="Last name">
            <input required value={form.lastName} onChange={update("lastName")} />
          </Field>
        </div>
        <Field label="Email">
          <input type="email" required value={form.email} onChange={update("email")} />
        </Field>
        <Field label="Phone (optional)">
          <input value={form.phone} onChange={update("phone")} />
        </Field>
        <div className="field-row">
          <Field label="Password">
            <input type="password" required minLength={8} value={form.password} onChange={update("password")} />
          </Field>
          <Field label="Confirm password">
            <input type="password" required value={form.confirm} onChange={update("confirm")} />
          </Field>
        </div>
        <ErrorNote error={error} />
        {notice && <p className="success-note">{notice}</p>}
        <button className="button primary wide" type="submit" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>
        <p className="muted">Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </main>
  );
}
