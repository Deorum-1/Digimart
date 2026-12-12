import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { ErrorNote, Field, SuccessNote } from "../components/ui.jsx";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    try {
      await api("/api/auth/reset-password", {
        method: "POST",
        body: { token, newPassword: password },
      });
      setDone(true);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="container section narrow auth-page">
      <h1>Reset your password</h1>
      <form onSubmit={submit} className="panel">
        <Field label="Reset token">
          <input required value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste the token from your email" />
        </Field>
        <Field label="New password">
          <input type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <Field label="Confirm new password">
          <input type="password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </Field>
        <ErrorNote error={error} />
        {done && (
          <SuccessNote>
            Password updated. <Link to="/login">Sign in with your new password</Link>.
          </SuccessNote>
        )}
        <button className="button primary wide" type="submit" disabled={done}>Update password</button>
      </form>
    </main>
  );
}
