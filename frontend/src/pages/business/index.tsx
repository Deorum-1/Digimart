import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ErrorNote, Spinner, SuccessNote, Field, StatusPill, EmptyState } from "@/components/ui";
import RequireAuth from "@/components/RequireAuth";

function BusinessSelector({ businesses, current, onSelect }: any) {
  if (!businesses || businesses.length === 0) return null;
  return (
    <div className="row-between">
      <label className="field inline">
        Business:
        <select value={current?.id ?? ""} onChange={(e: any) => onSelect(businesses.find((b: any) => b.id === e.target.value))}>
          {businesses.map((b: any) => (
            <option key={b.id} value={b.id}>{b.legalName ?? b.tradingName ?? b.id}</option>
          ))}
        </select>
      </label>
      <StatusPill status={current?.status} />
    </div>
  );
}

function DashboardTab({ business }: any) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setData(null);
    api(`/api/procurement/businesses/${business.id}/dashboard`)
      .then((body: any) => setData(body?.data))
      .catch((err: any) => setError(err.message));
  }, [business.id]);

  if (error) return <ErrorNote error={error} />;
  if (!data) return <Spinner />;
  return (
    <div className="stat-grid">
      <div className="stat-card"><strong>{data.totalRfqs}</strong><span>Total RFQs</span></div>
      <div className="stat-card"><strong>{data.openRfqs}</strong><span>Open RFQs</span></div>
      <div className="stat-card"><strong>{data.addressCount}</strong><span>Saved addresses</span></div>
      <div className="stat-card"><strong>{data.membershipRole}</strong><span>Your role</span></div>
    </div>
  );
}

function RfqsTab({ business }: any) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ title: "", description: "", itemName: "", quantity: 1, specification: "" });

  const load = () => {
    api("/api/procurement/rfqs/mine")
      .then((body: any) => setList((body?.data ?? []).filter((r: any) => r.businessId === business.id)))
      .catch((err: any) => setError(err.message));
  };
  useEffect(load, [business.id]);

  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: any) => {
    e.preventDefault();
    setError(""); setNotice("");
    try {
      await api("/api/procurement/rfqs", {
        method: "POST",
        body: {
          businessId: business.id,
          title: form.title,
          description: form.description || undefined,
          items: [{
            name: form.itemName,
            quantity: Number(form.quantity),
            specification: form.specification || undefined,
          }],
        },
      });
      setNotice("RFQ submitted. Our team will respond with a quote.");
      setForm({ title: "", description: "", itemName: "", quantity: 1, specification: "" });
      load();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <h2>Request for quotation</h2>
      <ErrorNote error={error} />
      <SuccessNote note={notice} />
      <form onSubmit={submit} className="panel block">
        <Field label="Title *" value={form.title} onChange={set("title")} required />
        <Field label="Description" value={form.description} onChange={set("description")} />
        <div className="field-row">
          <Field label="Item *" value={form.itemName} onChange={set("itemName")} required />
          <Field label="Quantity *" type="number" min="1" value={form.quantity} onChange={set("quantity")} required />
        </div>
        <Field label="Specification / part number" value={form.specification} onChange={set("specification")} />
        <button className="button primary" type="submit">Submit RFQ</button>
      </form>

      <h3>Previous requests</h3>
      {list === null ? <Spinner /> : list.length === 0 ? (
        <p className="muted">No RFQs for this business yet.</p>
      ) : (
        <table className="data-table">
          <thead><tr><th>RFQ</th><th>Title</th><th>Status</th><th>Submitted</th></tr></thead>
          <tbody>
            {list.map((rfq: any) => (
              <tr key={rfq.id}>
                <td>{rfq.rfqNumber ?? rfq.id.slice(0, 8)}</td>
                <td>{rfq.title}</td>
                <td><StatusPill status={rfq.status} /></td>
                <td>{new Date(rfq.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function MembersTab({ business }: any) {
  const [members, setMembers] = useState(null);
  const [invitations, setInvitations] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState({ email: "", role: "MEMBER" });

  const load = () => {
    api(`/api/procurement/businesses/${business.id}/members`)
      .then((body: any) => setMembers(body?.data ?? []))
      .catch((err: any) => setError(err.message));
    api(`/api/procurement/businesses/${business.id}/invitations`)
      .then((body: any) => setInvitations(body?.data ?? []))
      .catch(() => setInvitations([]));
  };
  useEffect(load, [business.id]);

  const sendInvite = async (e: any) => {
    e.preventDefault();
    setError(""); setNotice("");
    try {
      await api(`/api/procurement/businesses/${business.id}/invitations`, {
        method: "POST",
        body: invite,
      });
      setNotice(`Invitation sent to ${invite.email}.`);
      setInvite({ email: "", role: "MEMBER" });
      load();
    } catch (err: any) { setError(err.message); }
  };

  const resend = async (id: string) => {
    try {
      await api(`/api/procurement/businesses/${business.id}/invitations/${id}/resend`, { method: "POST" });
      setNotice("Invitation resent.");
      load();
    } catch (err: any) { setError(err.message); }
  };

  const revoke = async (id: string) => {
    try {
      await api(`/api/procurement/businesses/${business.id}/invitations/${id}`, { method: "DELETE" });
      setNotice("Invitation revoked.");
      load();
    } catch (err: any) { setError(err.message); }
  };

  const setStatus = async (memberId: string, status: string) => {
    try {
      await api(`/api/procurement/businesses/${business.id}/members/${memberId}/status`, {
        method: "PATCH",
        body: { status },
      });
      load();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <h2>Team members</h2>
      <ErrorNote error={error} />
      <SuccessNote note={notice} />
      {members === null ? <Spinner /> : members.length === 0 ? (
        <p className="muted">No members yet.</p>
      ) : (
        <table className="data-table">
          <thead><tr><th>Member</th><th>Role</th><th>Status</th><th /></tr></thead>
          <tbody>
            {members.map((m: any) => (
              <tr key={m.id}>
                <td>{m.user?.email ?? m.userId}</td>
                <td>{m.role}</td>
                <td><StatusPill status={m.status} /></td>
                <td>
                  {m.status === "ACTIVE" ? (
                    <button type="button" className="linklike danger" onClick={() => setStatus(m.id, "SUSPENDED")}>Suspend</button>
                  ) : (
                    <button type="button" className="linklike" onClick={() => setStatus(m.id, "ACTIVE")}>Reactivate</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3>Invite a teammate</h3>
      <form onSubmit={sendInvite} className="panel block">
        <div className="field-row">
          <Field label="Email *" type="email" value={invite.email} onChange={(e: any) => setInvite((i: any) => ({ ...i, email: e.target.value }))} required />
          <label className="field">
            Role
            <select value={invite.role} onChange={(e: any) => setInvite((i: any) => ({ ...i, role: e.target.value }))}>
              <option value="MEMBER">Member</option>
              <option value="APPROVER">Approver</option>
              <option value="OWNER">Owner</option>
            </select>
          </label>
        </div>
        <button className="button primary" type="submit">Send invitation</button>
      </form>

      {invitations !== null && invitations.length > 0 && (
        <>
          <h3>Pending invitations</h3>
          <table className="data-table">
            <thead><tr><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
            <tbody>
              {invitations.map((inv: any) => (
                <tr key={inv.id}>
                  <td>{inv.email}</td>
                  <td>{inv.role}</td>
                  <td><StatusPill status={inv.status} /></td>
                  <td className="row-actions">
                    {inv.status === "PENDING" && (
                      <>
                        <button type="button" className="linklike" onClick={() => resend(inv.id)}>Resend</button>
                        <button type="button" className="linklike danger" onClick={() => revoke(inv.id)}>Revoke</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function ActivityTab({ business }: any) {
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api(`/api/procurement/businesses/${business.id}/activity`)
      .then((body: any) => setActivity(body?.data ?? []))
      .catch((err: any) => setError(err.message));
  }, [business.id]);

  if (error) return <ErrorNote error={error} />;
  if (activity === null) return <Spinner />;
  if (activity.length === 0) return <p className="muted">No recorded activity yet.</p>;
  return (
    <ul className="activity-feed">
      {activity.map((entry: any) => (
        <li key={entry.id} className="panel">
          <strong>{entry.action}</strong>
          <p className="muted">{entry.description ?? ""}</p>
          <small className="muted">{new Date(entry.createdAt).toLocaleString()}</small>
        </li>
      ))}
    </ul>
  );
}

function AddressesTab({ business }: any) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ label: "", fullName: "", phone: "", street: "", city: "", state: "", postalCode: "", country: "Nigeria", isDefault: false });

  const load = () => {
    api(`/api/procurement/businesses/${business.id}/addresses`)
      .then((body: any) => setList(body?.data ?? []))
      .catch((err: any) => setError(err.message));
  };
  useEffect(load, [business.id]);

  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = async (e: any) => {
    e.preventDefault();
    setError(""); setNotice("");
    try {
      await api(`/api/procurement/businesses/${business.id}/addresses`, { method: "POST", body: form });
      setNotice("Business address added.");
      setForm({ label: "", fullName: "", phone: "", street: "", city: "", state: "", postalCode: "", country: "Nigeria", isDefault: false });
      load();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <h2>Business addresses</h2>
      <ErrorNote error={error} />
      <SuccessNote note={notice} />
      {list === null ? <Spinner /> : list.length === 0 ? (
        <p className="muted">No business addresses saved yet.</p>
      ) : (
        <ul className="address-options">
          {list.map((address: any) => (
            <li key={address.id} className="address-option">
              <div>
                <strong>{address.label || "Address"}</strong>
                <p className="muted">
                  {address.fullName} · {address.phone}<br />
                  {address.street}, {address.city}, {address.state} {address.postalCode} {address.country}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3>Add a business address</h3>
      <form onSubmit={submit} className="panel block">
        <div className="field-row">
          <Field label="Label" value={form.label} onChange={set("label")} placeholder="Warehouse, HQ…" />
          <Field label="Recipient" value={form.fullName} onChange={set("fullName")} required />
        </div>
        <Field label="Phone" value={form.phone} onChange={set("phone")} required />
        <Field label="Street address" value={form.street} onChange={set("street")} required />
        <div className="field-row">
          <Field label="City" value={form.city} onChange={set("city")} required />
          <Field label="State" value={form.state} onChange={set("state")} required />
        </div>
        <div className="field-row">
          <Field label="Postal code" value={form.postalCode} onChange={set("postalCode")} />
          <Field label="Country" value={form.country} onChange={set("country")} required />
        </div>
        <label className="field inline">
          <input type="checkbox" checked={form.isDefault} onChange={set("isDefault")} />
          Set as default business address
        </label>
        <button className="button primary" type="submit">Add address</button>
      </form>
    </div>
  );
}

function SettingsTab({ business, onUpdated }: any) {
  const [form, setForm] = useState({
    tradingName: business.tradingName ?? "",
    industry: business.industry ?? "",
    companySize: business.companySize ?? "",
    businessType: business.businessType ?? "",
    phone: business.phone ?? "",
    website: business.website ?? "",
    registeredAddress: business.registeredAddress ?? "",
    operationalAddress: business.operationalAddress ?? "",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e: any) => {
    e.preventDefault();
    setError(""); setNotice("");
    try {
      await api(`/api/procurement/businesses/${business.id}`, { method: "PATCH", body: form });
      setNotice("Business profile updated.");
      onUpdated?.();
    } catch (err: any) { setError(err.message); }
  };

  const submitVerification = async () => {
    setError(""); setNotice("");
    try {
      await api(`/api/procurement/businesses/${business.id}/verification`, { method: "POST" });
      setNotice("Verification application submitted. You will be notified when it is reviewed.");
      onUpdated?.();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <h2>Business settings</h2>
      <ErrorNote error={error} />
      <SuccessNote note={notice} />

      <div className="panel row-between">
        <div>
          <strong>Verification status</strong>
          <p className="muted">
            {business.verificationStatus === "VERIFIED"
              ? "This business is verified."
              : business.verificationStatus === "SUBMITTED"
                ? "Your application is under review."
                : "Verified businesses get access to contract pricing and credit terms."}
          </p>
        </div>
        <div className="row-actions">
          <StatusPill status={business.verificationStatus} />
          {business.verificationStatus === "NOT_SUBMITTED" && (
            <button type="button" className="button primary" onClick={submitVerification}>
              Submit for verification
            </button>
          )}
        </div>
      </div>

      <form onSubmit={save} className="panel block">
        <h3>Profile</h3>
        <div className="field-row">
          <Field label="Trading name" value={form.tradingName} onChange={set("tradingName")} />
          <Field label="Industry" value={form.industry} onChange={set("industry")} />
        </div>
        <div className="field-row">
          <Field label="Company size" value={form.companySize} onChange={set("companySize")} />
          <Field label="Business type" value={form.businessType} onChange={set("businessType")} />
        </div>
        <div className="field-row">
          <Field label="Phone" value={form.phone} onChange={set("phone")} />
          <Field label="Website" value={form.website} onChange={set("website")} />
        </div>
        <Field label="Registered address" value={form.registeredAddress} onChange={set("registeredAddress")} />
        <Field label="Operational address" value={form.operationalAddress} onChange={set("operationalAddress")} />
        <button className="button primary" type="submit">Save profile</button>
      </form>
    </div>
  );
}

export default function BusinessPortal() {
  const [businesses, setBusinesses] = useState(null);
  const [current, setCurrent] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("dashboard");
  const [inviteToken, setInviteToken] = useState("");
  const [inviteNote, setInviteNote] = useState("");

  useEffect(() => {
    api("/api/procurement/businesses/mine")
      .then((body: any) => {
        const list = body?.data ?? [];
        setBusinesses(list);
        if (list.length > 0) setCurrent(list[0]);
      })
      .catch((err: any) => setError(err.message));
  }, []);

  const acceptInvite = async (e: any) => {
    e.preventDefault();
    setError(""); setInviteNote("");
    try {
      await api(`/api/procurement/invitations/${encodeURIComponent(inviteToken.trim())}/accept`, { method: "POST" });
      setInviteNote("Invitation accepted. Reloading…");
      const body = await api("/api/procurement/businesses/mine");
      const list = body?.data ?? [];
      setBusinesses(list);
      if (list.length > 0) setCurrent(list[0]);
    } catch (err: any) { setError(err.message); }
  };

  if (businesses === null && !error) {
    return (
      <RequireAuth>
        <main className="container section"><Spinner /></main>
      </RequireAuth>
    );
  }

  const noBusiness = !current;

  return (
    <RequireAuth>
      <main className="container section wide">
        <h1>Business portal</h1>
        <ErrorNote error={error} />

        {noBusiness ? (
          <>
            <EmptyState
              title="No business account yet"
              body="Register your organisation to unlock bulk procurement, RFQs and team purchasing."
              action={<Link className="button primary" href="/business/register">Register a business</Link>}
            />
            <div className="panel">
              <h2>Joined by invitation?</h2>
              <SuccessNote note={inviteNote} />
              <form onSubmit={acceptInvite} className="row-actions">
                <input
                  type="text"
                  placeholder="Paste your invitation token"
                  value={inviteToken}
                  onChange={(e: any) => setInviteToken(e.target.value)}
                  required
                />
                <button className="button primary" type="submit">Accept invitation</button>
              </form>
            </div>
          </>
        ) : (
          <>
            <BusinessSelector businesses={businesses} current={current} onSelect={setCurrent} />
            <nav className="tab-bar">
              {["dashboard", "rfqs", "members", "addresses", "settings", "activity"].map((name) => (
                <button
                  key={name}
                  type="button"
                  className={tab === name ? "tab active" : "tab"}
                  onClick={() => setTab(name)}
                >
                  {name === "rfqs" ? "RFQs" : name[0].toUpperCase() + name.slice(1)}
                </button>
              ))}
            </nav>
            {tab === "dashboard" && <DashboardTab business={current} />}
            {tab === "rfqs" && <RfqsTab business={current} />}
            {tab === "members" && <MembersTab business={current} />}
            {tab === "addresses" && <AddressesTab business={current} />}
            {tab === "settings" && (
              <SettingsTab
                business={current}
                onUpdated={() => {
                  api("/api/procurement/businesses/mine")
                    .then((body: any) => {
                      const list = body?.data ?? [];
                      setBusinesses(list);
                      setCurrent(list.find((b: any) => b.id === current.id) ?? list[0] ?? null);
                    })
                    .catch(() => undefined);
                }}
              />
            )}
            {tab === "activity" && <ActivityTab business={current} />}
          </>
        )}
      </main>
    </RequireAuth>
  );
}
