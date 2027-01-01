import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "@/lib/auth";
import { ErrorNote, Field, SuccessNote } from "@/components/ui";
import GoogleSignInButton from "@/components/GoogleSignInButton";

const EMPTY_FORM = {
  firstName: "", lastName: "", email: "", phone: "", password: "", confirm: "",
};



export default function Register() {
  const { register, login, loginWithGoogle } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const update = (key: string) => (event: any) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!form.firstName.trim()) errors.firstName = "Enter your first name.";
    if (!form.lastName.trim()) errors.lastName = "Enter your last name.";
    const email = form.email.trim();
    if (!email) errors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
    if (form.phone.trim() && !/^[+()\d\s-]{7,20}$/.test(form.phone.trim())) {
      errors.phone = "Enter a valid phone number or leave it blank.";
    }
    if (!form.password) errors.password = "Choose a password.";
    else if (form.password.length < 8) errors.password = "Use at least 8 characters.";
    if (!form.confirm) errors.confirm = "Confirm your password.";
    else if (form.password !== form.confirm) errors.confirm = "Passwords do not match.";
    return errors;
  };

  const submit = async (event: any) => {
    event.preventDefault();
    if (busy || done) return;
    setError("");
    setNotice("");
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      const created = await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      // Sign the new account in straight away so they land back on the
      // storefront as a signed-in customer instead of a dead-end login page.
      try {
        await login(form.email.trim(), form.password);
      } catch {
        /* account exists even if the automatic sign-in fails — fall back to /login */
      }
      setNotice(
        `Welcome${created?.firstName ? `, ${created.firstName}` : ""} — your account is ready. Taking you back to the storefront…`,
      );
      setDone(true);
      setForm({ ...EMPTY_FORM });
      setTimeout(() => router.push("/?welcome=1"), 1500);
    } catch (err: any) {
      const message = String(err?.message ?? "Registration failed");
      if (/already exists/i.test(message)) setFieldErrors({ email: message });
      else setError(message);
      setBusy(false);
    }
  };

  const googleSignIn = async (credential: string) => {
    if (busy || done) return;
    setError("");
    setBusy(true);
    try {
      await loginWithGoogle(credential);
      setNotice("You’re signed in with Google. Taking you back to the storefront…");
      setDone(true);
      setTimeout(() => router.push("/?welcome=1"), 1500);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="container narrow auth-page">
      <h1>{done ? "Account created" : "Create your account"}</h1>
      <p className="muted">
        {done ? "You are signed in. Redirecting to the homepage…" : "Shop individually or set up a business account later."}
      </p>

      {done ? (
        <div className="panel auth-panel auth-done" role="status">
          <SuccessNote>{notice}</SuccessNote>
          <div className="auth-done-actions">
            <Link className="button primary wide" href="/">Continue shopping</Link>
            <Link className="button secondary wide" href="/account">Go to your account</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="panel auth-panel">
          <div className="field-row">
            <Field label="First name" error={fieldErrors.firstName}>
              <input
                autoComplete="given-name"
                value={form.firstName}
                onChange={update("firstName")}
                aria-invalid={Boolean(fieldErrors.firstName)}
              />
            </Field>
            <Field label="Last name" error={fieldErrors.lastName}>
              <input
                autoComplete="family-name"
                value={form.lastName}
                onChange={update("lastName")}
                aria-invalid={Boolean(fieldErrors.lastName)}
              />
            </Field>
          </div>
          <Field label="Email" error={fieldErrors.email}>
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              value={form.email}
              onChange={update("email")}
              aria-invalid={Boolean(fieldErrors.email)}
            />
          </Field>
          <Field label="Phone (optional)" error={fieldErrors.phone}>
            <input
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={update("phone")}
              aria-invalid={Boolean(fieldErrors.phone)}
            />
          </Field>
          <div className="field-row">
            <Field label="Password" error={fieldErrors.password}>
              <input
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={update("password")}
                aria-invalid={Boolean(fieldErrors.password)}
              />
            </Field>
            <Field label="Confirm password" error={fieldErrors.confirm}>
              <input
                type="password"
                autoComplete="new-password"
                value={form.confirm}
                onChange={update("confirm")}
                aria-invalid={Boolean(fieldErrors.confirm)}
              />
            </Field>
          </div>
          <p className="auth-hint">Use at least 8 characters.</p>
          <ErrorNote error={error} />
          <button className="button primary wide" type="submit" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
          </button>
          <div className="auth-divider"><span>or</span></div>
          <GoogleSignInButton onCredential={googleSignIn} />
          <p className="muted auth-switch">Already registered? <Link href="/login">Sign in</Link></p>
        </form>
      )}
    </main>
  );
}
