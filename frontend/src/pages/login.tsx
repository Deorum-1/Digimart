import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "@/lib/auth";
import { ErrorNote, Field } from "@/components/ui";

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const from = typeof router.query.from === "string" ? router.query.from : "/account";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: any) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      router.push(from);
    } catch (err: any) {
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
          <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Password">
          <input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <ErrorNote error={error} />
        <button className="button primary wide" type="submit" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <div className="row-between">
          <Link href="/forgot-password" className="linklike">Forgot password?</Link>
          <Link href="/register" className="linklike">Create an account</Link>
        </div>
      </form>
    </main>
  );
}
