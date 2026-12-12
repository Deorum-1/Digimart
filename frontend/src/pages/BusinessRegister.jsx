import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { ErrorNote, Field } from "../components/ui.jsx";

const EMPTY = {
  legalName: "",
  tradingName: "",
  registrationNumber: "",
  industry: "",
  companySize: "",
  businessType: "",
  email: "",
  phone: "",
  website: "",
  registeredAddress: "",
  operationalAddress: "",
};

export default function BusinessRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await api("/api/procurement/businesses", { method: "POST", body: form });
      navigate("/business");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <main className="container section narrow">
      <h1>Register a business account</h1>
      <p className="muted">
        Set up a procurement account for your organisation. You become the owner and can invite
        teammates, request quotes and track orders centrally.
      </p>
      <ErrorNote error={error} />
      <form onSubmit={submit} className="panel block">
        <h2>Company details</h2>
        <div className="field-row">
          <Field label="Legal name *" value={form.legalName} onChange={set("legalName")} required />
          <Field label="Trading name" value={form.tradingName} onChange={set("tradingName")} />
        </div>
        <div className="field-row">
          <Field label="Registration number (RC)" value={form.registrationNumber} onChange={set("registrationNumber")} />
          <Field label="Industry" value={form.industry} onChange={set("industry")} placeholder="e.g. Telecommunications" />
        </div>
        <div className="field-row">
          <Field label="Company size" value={form.companySize} onChange={set("companySize")} placeholder="e.g. 50-200" />
          <Field label="Business type" value={form.businessType} onChange={set("businessType")} placeholder="e.g. Ltd, PLC" />
        </div>
        <h2>Contact</h2>
        <div className="field-row">
          <Field label="Official email *" type="email" value={form.email} onChange={set("email")} required />
          <Field label="Phone" value={form.phone} onChange={set("phone")} />
        </div>
        <Field label="Website" value={form.website} onChange={set("website")} placeholder="https://" />
        <h2>Addresses</h2>
        <Field label="Registered address" value={form.registeredAddress} onChange={set("registeredAddress")} />
        <Field label="Operational address" value={form.operationalAddress} onChange={set("operationalAddress")} />
        <button className="button primary" type="submit" disabled={saving}>
          {saving ? "Registering…" : "Register business"}
        </button>
      </form>
    </main>
  );
}
