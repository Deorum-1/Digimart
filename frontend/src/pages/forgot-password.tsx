import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ErrorNote, Field, SuccessNote } from "@/components/ui";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (event: any) => {
    event.preventDefault();
    setError("");
    try {
      await api("/api/auth/forgot-password", { method: "POST", body: { email } });
      setSent(true);
    } catch (err: any) {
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
        <p className="muted"><Link href="/login">Back to sign in</Link></p>
      </form>
    </main>
  );
}
