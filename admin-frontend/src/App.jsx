import { useEffect, useState } from "react";
import {
  api,
  setSessionAuthenticated,
  clearTokens,
} from "./lib/api.js";
import Admin from "./pages/Admin.jsx";
import { Field, Spinner } from "./components/ui.jsx";

const USER_KEY = "digimart.adminUser";

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    const user = raw ? JSON.parse(raw) : null;
    return user?.role === "ADMIN" ? user : null;
  } catch {
    return null;
  }
};

export default function App() {
  const [user, setUser] = useState(readStoredUser);
  const [checking, setChecking] = useState(Boolean(readStoredUser()));
  const [authError, setAuthError] = useState("");

  // Re-validate the stored session against an admin-only endpoint on load.
  useEffect(() => {
    if (!user) {
      setChecking(false);
      return;
    }
    api("/api/admin/dashboard")
      .then(() => {
        setSessionAuthenticated(true);
        setChecking(false);
      })
      .catch(() => {
        clearTokens();
        localStorage.removeItem(USER_KEY);
        setUser(null);
        setChecking(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (checking) {
    return (
      <main className="container section narrow">
        <Spinner label="Checking your session..." />
      </main>
    );
  }

  if (!user) {
    return <LoginForm onSignedIn={setUser} />;
  }

  const signOut = async () => {
    setAuthError("");
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch (error) {
      setAuthError(error.message);
      return;
    }
    clearTokens();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  return (
    <>
      <a className="skip-link" href="#admin-main">Skip to content</a>
      <div className="topbar">
        <div className="container topbar-inner">
          <span className="admin-brand">
            <img src="/admin/digimart-logo-dark.png" alt="Digital Hub NG — Your Digital Store" />
            Admin console
          </span>
          <nav>
            {authError && <span role="alert" className="error-note">{authError}</span>}
            <button
              type="button"
              className="linklike"
              onClick={signOut}
            >
              Sign out ({user.email})
            </button>
          </nav>
        </div>
      </div>
      <Admin />
    </>
  );
}

function LoginForm({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = await api("/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      if (body.data?.user?.role !== "ADMIN") {
        await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        clearTokens();
        setError("This account does not have admin access.");
        return;
      }
      setSessionAuthenticated(true);
      localStorage.setItem(USER_KEY, JSON.stringify(body.data.user));
      onSignedIn(body.data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container section narrow">
      <h1>Admin sign in</h1>
      <p className="muted">
        Staff access only. The storefront is at{" "}
        <a href={process.env.NEXT_PUBLIC_FRONTEND_URL ?? "http://localhost:3000"}>
          {process.env.NEXT_PUBLIC_FRONTEND_URL
            ? new URL(process.env.NEXT_PUBLIC_FRONTEND_URL).host
            : "localhost:3000"}
        </a>.
      </p>
      <form
        className="block"
        onSubmit={submit}
        style={{ maxWidth: 420, marginTop: 18 }}
      >
        {error && <div className="error-note">{error}</div>}
        <Field label="Email">
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <button className="button primary" type="submit" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
