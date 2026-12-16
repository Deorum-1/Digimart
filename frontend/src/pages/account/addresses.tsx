import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import RequireAuth from "@/components/RequireAuth";
import { ErrorNote, Spinner, EmptyState, Field } from "@/components/ui";

const EMPTY = { label: "", fullName: "", phone: "", street: "", city: "", state: "", postalCode: "", country: "Nigeria", isDefault: false };

function Addresses() {
  const [list, setList] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = () => {
    api("/api/addresses")
      .then((body: any) => setList(body?.data ?? []))
      .catch((err: any) => setError(err.message));
  };
  useEffect(() => { load(); }, []);

  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = async (e: any) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      if (editingId) {
        await api(`/api/addresses/${editingId}`, { method: "PUT", body: form });
        setNotice("Address updated.");
      } else {
        await api("/api/addresses", { method: "POST", body: form });
        setNotice("Address added.");
      }
      setForm(EMPTY);
      setEditingId(null);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const edit = (address: any) => {
    setEditingId(address.id);
    setForm({ ...EMPTY, ...address, isDefault: Boolean(address.isDefault) });
  };

  const remove = async (id: any) => {
    setError("");
    try {
      await api(`/api/addresses/${id}`, { method: "DELETE" });
      setNotice("Address removed.");
      if (editingId === id) { setEditingId(null); setForm(EMPTY); }
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <main className="container section narrow">
      <h1>Addresses</h1>
      <ErrorNote error={error} />
      {notice && <p className="success-note">{notice}</p>}

      {list === null ? <Spinner /> : list.length === 0 ? (
        <p className="muted">No saved addresses yet. Add one below to speed up checkout.</p>
      ) : (
        <ul className="address-options">
          {list.map((address: any) => (
            <li key={address.id} className="address-option">
              <div>
                <strong>{address.label || "Address"}</strong> {address.isDefault && <span className="status-pill ok">Default</span>}
                <p className="muted">
                  {address.fullName} · {address.phone}<br />
                  {address.street}, {address.city}, {address.state} {address.postalCode} {address.country}
                </p>
              </div>
              <div className="row-actions">
                <button type="button" className="linklike" onClick={() => edit(address)}>Edit</button>
                <button type="button" className="linklike danger" onClick={() => remove(address.id)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="panel">
        <h2>{editingId ? "Edit address" : "Add an address"}</h2>
        <form onSubmit={submit} className="block">
          <Field label="Label" value={form.label} onChange={set("label")} placeholder="Home, Office…" />
          <Field label="Full name" value={form.fullName} onChange={set("fullName")} required autoComplete="name" />
          <Field label="Phone" value={form.phone} onChange={set("phone")} required type="tel" autoComplete="tel" />
          <Field label="Street address" value={form.street} onChange={set("street")} required autoComplete="street-address" />
          <div className="field-row">
            <Field label="City" value={form.city} onChange={set("city")} required autoComplete="address-level2" />
            <Field label="State" value={form.state} onChange={set("state")} required autoComplete="address-level1" />
          </div>
          <div className="field-row">
            <Field label="Postal code" value={form.postalCode} onChange={set("postalCode")} autoComplete="postal-code" />
            <Field label="Country" value={form.country} onChange={set("country")} required autoComplete="country-name" />
          </div>
          <label className="field inline">
            <input type="checkbox" checked={form.isDefault} onChange={set("isDefault")} />
            Set as default address
          </label>
          <div className="row-actions">
            <button className="button primary" type="submit">{editingId ? "Save changes" : "Add address"}</button>
            {editingId && (
              <button type="button" className="linklike" onClick={() => { setEditingId(null); setForm(EMPTY); }}>Cancel edit</button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}

export default function AddressesPage() {
  return (
    <RequireAuth>
      <Addresses />
    </RequireAuth>
  );
}
