import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api } from "@/lib/api";
import { useQueryParams } from "@/lib/useQueryParams";
import { Spinner } from "@/components/ui";

export default function VerifyEmail() {
  const router = useRouter();
  const { params } = useQueryParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState(token ? "verifying" : "missing");

  useEffect(() => {
    if (!router.isReady) return;
    if (!token) return;
    api("/api/auth/email-verification/verify", { method: "POST", body: { token } })
      .then(() => setState("verified"))
      .catch(() => setState("failed"));
  }, [token, router.isReady]);

  if (!router.isReady) return <main className="container section narrow center-page"><Spinner /></main>;

  return (
    <main className="container section narrow center-page">
      <h1>Email verification</h1>
      {state === "verifying" && <Spinner label="Verifying your email..." />}
      {state === "verified" && (
        <div className="panel">
          <p className="success-note">Your email address is verified. Thank you.</p>
          <Link className="button primary" href="/account">Go to your dashboard</Link>
        </div>
      )}
      {(state === "failed" || state === "missing") && (
        <div className="panel">
          <p className="error-note">
            {state === "missing"
              ? "No verification token was supplied."
              : "This verification link is invalid or has expired."}
          </p>
          <Link className="button secondary" href="/login">Sign in to resend verification</Link>
        </div>
      )}
    </main>
  );
}
