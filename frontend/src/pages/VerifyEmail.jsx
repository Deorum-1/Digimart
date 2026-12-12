import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Spinner } from "../components/ui.jsx";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState(token ? "verifying" : "missing");

  useEffect(() => {
    if (!token) return;
    api("/api/auth/email-verification/verify", { method: "POST", body: { token } })
      .then(() => setState("verified"))
      .catch(() => setState("failed"));
  }, [token]);

  return (
    <main className="container section narrow center-page">
      <h1>Email verification</h1>
      {state === "verifying" && <Spinner label="Verifying your email..." />}
      {state === "verified" && (
        <div className="panel">
          <p className="success-note">Your email address is verified. Thank you.</p>
          <Link className="button primary" to="/account">Go to your dashboard</Link>
        </div>
      )}
      {(state === "failed" || state === "missing") && (
        <div className="panel">
          <p className="error-note">
            {state === "missing"
              ? "No verification token was supplied."
              : "This verification link is invalid or has expired."}
          </p>
          <Link className="button secondary" to="/login">Sign in to resend verification</Link>
        </div>
      )}
    </main>
  );
}
