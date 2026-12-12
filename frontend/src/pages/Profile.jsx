import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { ErrorNote, Spinner, SuccessNote, Field } from "../components/ui.jsx";

const PREF_FIELDS = [
  ["emailEnabled", "Email notifications"],
  ["smsEnabled", "SMS notifications"],
  ["orderUpdates", "Order updates"],
  ["marketing", "Marketing & offers"],
  ["securityAlerts", "Security alerts"],
];

export default function Profile() {
  const { user, setUser } = useAuth();
  const [profile, setProfile] = useState({ firstName: "", lastName: "", phone: "" });
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [prefs, setPrefs] = useState(null);
  const [error, setError] = useState("");
  const [profileNote, setProfileNote] = useState("");
  const [passwordNote, setPasswordNote] = useState("");
  const [prefsNote, setPrefsNote] = useState("");
  const [contactChange, setContactChange] = useState({ type: "EMAIL_CHANGE", value: "" });
  const [contactNote, setContactNote] = useState("");
  const [deletionNote, setDeletionNote] = useState("");

  useEffect(() => {
    if (user) {
      setProfile({ firstName: user.firstName ?? "", lastName: user.lastName ?? "", phone: user.phone ?? "" });
    }
    api("/api/auth/notification-preferences")
      .then((body) => setPrefs(body?.data ?? body))
      .catch(() => setPrefs(null));
  }, [user]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setError(""); setProfileNote("");
    try {
      const body = await api("/api/auth/profile", { method: "PUT", body: profile });
      if (body?.data) setUser({ ...user, ...body.data });
      setProfileNote("Profile updated.");
    } catch (err) { setError(err.message); }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setError(""); setPasswordNote("");
    try {
      await api("/api/auth/change-password", { method: "PUT", body: passwords });
      setPasswordNote("Password changed.");
      setPasswords({ currentPassword: "", newPassword: "" });
    } catch (err) { setError(err.message); }
  };

  const savePrefs = async (e) => {
    e.preventDefault();
    setError(""); setPrefsNote("");
    try {
      const body = await api("/api/auth/notification-preferences", { method: "PUT", body: prefs });
      setPrefs(body?.data ?? prefs);
      setPrefsNote("Notification preferences saved.");
    } catch (err) { setError(err.message); }
  };

  const setP = (key) => (e) => setProfile((p) => ({ ...p, [key]: e.target.value }));
  const setW = (key) => (e) => setPasswords((p) => ({ ...p, [key]: e.target.value }));

  const requestContactChange = async (e) => {
    e.preventDefault();
    setError(""); setContactNote("");
    try {
      await api("/api/auth/contact-change/request", {
        method: "POST",
        body: contactChange,
      });
      setContactNote("Verification sent. Follow the instructions in your email to confirm the change.");
    } catch (err) { setError(err.message); }
  };

  const requestDeletion = async () => {
    if (!window.confirm("Request deletion of your account? This cannot be undone from the website.")) return;
    setError(""); setDeletionNote("");
    try {
      await api("/api/auth/deletion-request", { method: "POST" });
      setDeletionNote("Deletion request submitted. Our team will process it shortly.");
    } catch (err) { setError(err.message); }
  };

  return (
    <main className="container section narrow">
      <h1>Profile settings</h1>
      <ErrorNote error={error} />

      <div className="panel">
        <h2>Personal details</h2>
        {!user ? <Spinner /> : (
          <form onSubmit={saveProfile} className="block">
            <div className="field-row">
              <Field label="First name" value={profile.firstName} onChange={setP("firstName")} required />
              <Field label="Last name" value={profile.lastName} onChange={setP("lastName")} required />
            </div>
            <Field label="Phone" value={profile.phone} onChange={setP("phone")} />
            <p className="muted">Email: {user.email}</p>
            <SuccessNote note={profileNote} />
            <button className="button primary" type="submit">Save profile</button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2>Change password</h2>
        <form onSubmit={savePassword} className="block">
          <Field label="Current password" type="password" value={passwords.currentPassword} onChange={setW("currentPassword")} required />
          <Field label="New password" type="password" value={passwords.newPassword} onChange={setW("newPassword")} required minLength={8} />
          <SuccessNote note={passwordNote} />
          <button className="button primary" type="submit">Change password</button>
        </form>
      </div>

      <div className="panel">
        <h2>Notification preferences</h2>
        {prefs === null ? (
          <p className="muted">Preferences unavailable.</p>
        ) : (
          <form onSubmit={savePrefs} className="block">
            {PREF_FIELDS.map(([key, label]) => (
              <label key={key} className="field inline">
                <input
                  type="checkbox"
                  checked={Boolean(prefs[key])}
                  onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
            <SuccessNote note={prefsNote} />
            <button className="button primary" type="submit">Save preferences</button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2>Change email or phone</h2>
        <form onSubmit={requestContactChange} className="block">
          <div className="field-row">
            <label className="field">
              What to change
              <select
                value={contactChange.type}
                onChange={(e) => setContactChange((c) => ({ ...c, type: e.target.value }))}
              >
                <option value="EMAIL_CHANGE">Email address</option>
                <option value="PHONE_CHANGE">Phone number</option>
              </select>
            </label>
            <Field
              label="New value"
              value={contactChange.value}
              onChange={(e) => setContactChange((c) => ({ ...c, value: e.target.value }))}
              required
            />
          </div>
          <SuccessNote note={contactNote} />
          <button className="button primary" type="submit">Request change</button>
        </form>
      </div>

      <div className="panel">
        <h2>Danger zone</h2>
        <p className="muted">Request permanent deletion of your account and personal data.</p>
        <SuccessNote note={deletionNote} />
        <button type="button" className="linklike danger" onClick={requestDeletion}>
          Request account deletion
        </button>
      </div>
    </main>
  );
}
