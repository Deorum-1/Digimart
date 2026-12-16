import { Fragment, useEffect, useRef, useState } from "react";
import { api, formatNaira, uploadImage } from "../lib/api.js";
import {
  ErrorNote,
  SuccessNote,
  Spinner,
  StatusPill,
  Field,
  EmptyState,
} from "../components/ui.jsx";
import { ImageUpload } from "../components/ImageUpload.jsx";

const BUSINESS_STATUSES = [
  "PENDING",
  "UNDER_REVIEW",
  "VERIFIED",
  "REJECTED",
  "SUSPENDED",
  "INACTIVE",
];

// PATCH /api/procurement/businesses/:id/verification/review expects { status, note }
// with status in VERIFIED | REJECTED | MORE_INFO_REQUIRED.
const VERIFICATION_DECISIONS = ["VERIFIED", "REJECTED", "MORE_INFO_REQUIRED"];

const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"];
const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "orders", label: "Orders" },
  { id: "customers", label: "Customers" },
  { id: "businesses", label: "Businesses" },
  { id: "support", label: "Support tickets" },
  { id: "operations", label: "Enquiries & jobs" },
  { id: "payments", label: "Payments" },
  { id: "catalog", label: "Catalog" },
  { id: "categories", label: "Categories" },
  { id: "content", label: "Content" },
];

const asList = (value) => (Array.isArray(value) ? value : []);

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

const fmtAmount = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? formatNaira(num) : "—";
};

export default function Admin() {
  const [tab, setTab] = useState("overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const flash = (message) => {
    setNotice(message);
    setError("");
  };
  const fail = (message) => {
    setError(message);
    setNotice("");
  };
  const clearFlash = () => {
    setError("");
    setNotice("");
  };

  return (
    <main id="admin-main" className="container section wide">
      <h1>Admin console</h1>

      <div className="tab-bar">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab${t.id === tab ? " active" : ""}`}
            onClick={() => {
              setTab(t.id);
              clearFlash();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <ErrorNote error={error} />
      <SuccessNote>{notice}</SuccessNote>

      {/* Each tab mounts only while active, so its data loads lazily on first activation. */}
      {tab === "overview" && <OverviewTab />}
      {tab === "orders" && <OrdersTab />}
      {tab === "customers" && <CustomersTab />}
      {tab === "businesses" && <BusinessesTab onNotice={flash} onError={fail} />}
      {tab === "support" && <SupportTab onNotice={flash} onError={fail} />}
      {tab === "operations" && <OperationsTab onNotice={flash} onError={fail} />}
      {tab === "payments" && <PaymentsTab />}
      {tab === "catalog" && <CatalogTab onNotice={flash} onError={fail} />}
      {tab === "categories" && <CategoriesTab onNotice={flash} onError={fail} />}
      {tab === "content" && <ContentTab onNotice={flash} onError={fail} />}
    </main>
  );
}

/* 1. Overview */

function OverviewTab() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/dashboard")
      .then((body) => setStats(body?.data ?? null))
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return <p className="muted">Could not load the dashboard: {error}</p>;
  }
  if (!stats) return <Spinner />;

  return (
    <section>
      <div className="stat-grid">
        <div className="stat-card">
          <strong>{stats.totalOrders ?? 0}</strong>
          <span>Total orders</span>
        </div>
        <div className="stat-card">
          <strong>{stats.totalCustomers ?? 0}</strong>
          <span>Customers</span>
        </div>
        <div className="stat-card">
          <strong>{stats.totalProducts ?? 0}</strong>
          <span>Products ({stats.activeProducts ?? 0} active)</span>
        </div>
        <div className="stat-card">
          <strong>{fmtAmount(stats.totalRevenue)}</strong>
          <span>Revenue{stats.currency ? ` (${stats.currency})` : ""}</span>
        </div>
      </div>

      {asList(stats.ordersByStatus).length > 0 ? (
        <table className="data-table">
          <thead>
            <tr>
              <th>Order status</th>
              <th>Count</th>
            </tr>
          </thead>
          <tbody>
            {stats.ordersByStatus.map((row, i) => (
              <tr key={row?.status ?? i}>
                <td>
                  <StatusPill status={row?.status} />
                </td>
                <td>{row?.count ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">No orders yet.</p>
      )}
    </section>
  );
}

/* 2. Orders */

function OrdersTab() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/orders/all")
      .then((body) => setOrders(asList(body?.data)))
      .catch((err) => {
        setOrders([]);
        setError(err.message);
      });
  }, []);

  if (orders === null) return <Spinner />;
  if (error) return <p className="muted">Could not load orders: {error}</p>;
  if (orders.length === 0) {
    return <EmptyState title="No orders" hint="Orders will appear here once customers check out." />;
  }

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Order</th>
          <th>Customer</th>
          <th>Status</th>
          <th>Total</th>
          <th>Placed</th>
        </tr>
      </thead>
      <tbody>
        {orders.map((o, i) => (
          <tr key={o?.id ?? i}>
            <td>{o?.orderNumber ?? o?.id ?? "—"}</td>
            <td>
              {o?.customer
                ? `${o.customer.firstName ?? ""} ${o.customer.lastName ?? ""}`.trim() ||
                  o.customer.email ||
                  "—"
                : "—"}
            </td>
            <td>
              <StatusPill status={o?.status} />
            </td>
            <td>{fmtAmount(o?.totalAmount)}</td>
            <td>{fmtDate(o?.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* 3. Customers */

function CustomersTab() {
  const [customers, setCustomers] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/customers")
      .then((body) => setCustomers(asList(body?.data)))
      .catch(() => setCustomers([]));
  }, []);

  if (customers === null) return <Spinner />;
  if (error) return <p className="muted">Could not load customers: {error}</p>;
  if (customers.length === 0) {
    return <EmptyState title="No customers" hint="Customer accounts will appear here after sign-up." />;
  }

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Phone</th>
          <th>Orders</th>
          <th>Spent</th>
          <th>Joined</th>
        </tr>
      </thead>
      <tbody>
        {customers.map((c, i) => (
          <tr key={c?.id ?? i}>
            <td>
              {`${c?.firstName ?? ""} ${c?.lastName ?? ""}`.trim() || "—"}
            </td>
            <td>{c?.email ?? "—"}</td>
            <td>{c?.phone ?? "—"}</td>
            <td>{c?.totalOrders ?? 0}</td>
            <td>{fmtAmount(c?.totalSpent)}</td>
            <td>{fmtDate(c?.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* 4. Businesses */

function BusinessesTab({ onNotice, onError }) {
  const [businesses, setBusinesses] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    api("/api/admin/businesses")
      .then((body) => setBusinesses(asList(body?.data)))
      .catch(() => setBusinesses([]));
  }, []);

  const searchBusinesses = async (e) => {
    e.preventDefault();
    try {
      const body = await api(
        `/api/admin/businesses?search=${encodeURIComponent(search)}`,
      );
      setBusinesses(asList(body?.data));
    } catch (err) {
      onError(err.message);
    }
  };

  const setBusinessStatus = async (id, status) => {
    try {
      await api(`/api/admin/businesses/${id}/status`, {
        method: "PATCH",
        body: { status },
      });
      onNotice("Business status updated.");
      setBusinesses((list) =>
        list.map((b) => (b.id === id ? { ...b, status } : b)),
      );
    } catch (err) {
      onError(err.message);
    }
  };

  const reviewVerification = async (id, verificationStatus) => {
    if (!verificationStatus) return;
    const note = window.prompt(
      `Optional note for the ${verificationStatus} decision:`,
    );
    if (note === null) return; // cancelled
    try {
      await api(`/api/procurement/businesses/${id}/verification/review`, {
        method: "PATCH",
        body: { status: verificationStatus, note },
      });
      onNotice(`Verification review submitted: ${verificationStatus}.`);
      setBusinesses((list) =>
        list.map((b) =>
          b.id === id ? { ...b, verificationStatus } : b,
        ),
      );
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <section>
      <form onSubmit={searchBusinesses} className="toolbar">
        <input
          type="search"
          placeholder="Search businesses…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="button" type="submit">
          Search
        </button>
      </form>

      {businesses === null ? (
        <Spinner />
      ) : businesses.length === 0 ? (
        <p className="muted">No businesses found.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Email</th>
              <th>Status</th>
              <th>Verification</th>
              <th>Set status</th>
              <th>Verification review</th>
            </tr>
          </thead>
          <tbody>
            {businesses.map((b, i) => (
              <tr key={b?.id ?? i}>
                <td>
                  {b?.legalName ?? "—"}
                  {b?.tradingName ? ` (${b.tradingName})` : ""}
                </td>
                <td>{b?.email ?? "—"}</td>
                <td>
                  <StatusPill status={b?.status} />
                </td>
                <td>
                  <StatusPill status={b?.verificationStatus} />
                </td>
                <td>
                  <select
                    value={b?.status ?? ""}
                    onChange={(e) => setBusinessStatus(b.id, e.target.value)}
                  >
                    {BUSINESS_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    value=""
                    onChange={(e) => reviewVerification(b.id, e.target.value)}
                  >
                    <option value="">Review…</option>
                    {VERIFICATION_DECISIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* 5. Support tickets */

function SupportTab({ onNotice, onError }) {
  const [tickets, setTickets] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  useEffect(() => {
    api("/api/support/admin/all")
      .then((body) => setTickets(asList(body?.data)))
      .catch(() => setTickets([]));
  }, []);

  const patchTicket = async (id, patch, label) => {
    try {
      await api(`/api/support/${id}`, { method: "PATCH", body: patch });
      onNotice(`Ticket ${label} updated.`);
      setTickets((list) =>
        list.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      );
    } catch (err) {
      onError(err.message);
    }
  };

  const sendReply = async (e) => {
    e.preventDefault();
    if (!replyTo || !replyText.trim()) return;
    setReplying(true);
    try {
      await api(`/api/support/${replyTo}/messages`, {
        method: "POST",
        body: { message: replyText },
      });
      onNotice("Reply sent.");
      setReplyText("");
      setReplyTo(null);
    } catch (err) {
      onError(err.message);
    } finally {
      setReplying(false);
    }
  };

  if (tickets === null) return <Spinner />;
  if (tickets.length === 0) {
    return <EmptyState title="No support tickets" hint="Customer tickets will appear here." />;
  }

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Subject</th>
          <th>Category</th>
          <th>Priority</th>
          <th>Status</th>
          <th>Opened</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {tickets.map((t, i) => (
          <Fragment key={t?.id ?? i}>
            <tr>
              <td>{t?.subject ?? "—"}</td>
              <td>{t?.category ?? "—"}</td>
              <td>
                <select
                  value={t?.priority ?? "MEDIUM"}
                  onChange={(e) =>
                    patchTicket(t.id, { priority: e.target.value }, "priority")
                  }
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <select
                  value={t?.status ?? "OPEN"}
                  onChange={(e) =>
                    patchTicket(t.id, { status: e.target.value }, "status")
                  }
                >
                  {TICKET_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </td>
              <td>{fmtDate(t?.createdAt)}</td>
              <td className="row-actions">
                <button
                  type="button"
                  className="linklike"
                  onClick={() => {
                    setReplyTo(replyTo === t?.id ? null : t?.id);
                    setReplyText("");
                  }}
                >
                  {replyTo === t?.id ? "Cancel reply" : "Reply"}
                </button>
              </td>
            </tr>
            {replyTo === t?.id && (
              <tr>
                <td colSpan={6}>
                  <form onSubmit={sendReply} className="block">
                    <Field label="Reply to this ticket">
                      <textarea
                        rows={3}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write your reply…"
                      />
                    </Field>
                    <button
                      className="button primary"
                      type="submit"
                      disabled={replying || !replyText.trim()}
                    >
                      Send reply
                    </button>
                  </form>
                </td>
              </tr>
            )}
            </Fragment>
          ))}
      </tbody>
    </table>
  );
}

/* 6. Enquiries & jobs */

function OperationsTab({ onNotice, onError }) {
  const [enquiries, setEnquiries] = useState(null);
  const [jobs, setJobs] = useState(null);
  const [retryingId, setRetryingId] = useState(null);

  useEffect(() => {
    api("/api/operations/enquiries")
      .then((body) => setEnquiries(asList(body?.data)))
      .catch((err) => {
        setEnquiries([]);
        onError(`Could not load enquiries: ${err.message}`);
      });
    api("/api/operations/jobs")
      .then((body) => setJobs(asList(body?.data)))
      .catch(() => setJobs([]));
  }, []);

  const retryJob = async (id) => {
    setRetryingId(id);
    try {
      await api(`/api/operations/jobs/${id}/retry`, { method: "POST" });
      onNotice("Job retry requested.");
    } catch (err) {
      onError(err.message);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <section>
      <h2>Enquiries</h2>
      {enquiries === null ? (
        <Spinner />
      ) : enquiries.length === 0 ? (
        <p className="muted">No enquiries yet.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Subject</th>
              <th>Message</th>
              <th>Status</th>
              <th>Received</th>
            </tr>
          </thead>
          <tbody>
            {enquiries.map((enq, i) => (
              <tr key={enq?.id ?? i}>
                <td>{enq?.name ?? "—"}</td>
                <td>{enq?.email ?? "—"}</td>
                <td>{enq?.subject ?? "—"}</td>
                <td>{enq?.message ?? "—"}</td>
                <td>
                  <StatusPill status={enq?.status} />
                </td>
                <td>{fmtDate(enq?.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Background jobs</h2>
      {jobs === null ? (
        <Spinner />
      ) : jobs.length === 0 ? (
        <p className="muted">No jobs recorded.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Status</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job, i) => (
              <tr key={job?.id ?? i}>
                <td>{job?.type ?? job?.name ?? job?.id ?? "—"}</td>
                <td>
                  <StatusPill status={job?.status} />
                </td>
                <td>{fmtDate(job?.createdAt)}</td>
                <td className="row-actions">
                  <button
                    type="button"
                    className="linklike"
                    disabled={retryingId === job?.id}
                    onClick={() => retryJob(job.id)}
                  >
                    {retryingId === job?.id ? "Retrying…" : "Retry"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* 7. Payments */

function PaymentsTab() {
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/payments/admin/all")
      .then((body) => setPayments(asList(body?.data)))
      .catch((err) => {
        setPayments([]);
        setError(err.message);
      });
  }, []);

  if (payments === null) return <Spinner />;
  if (error) return <p className="muted">Could not load payments: {error}</p>;
  if (payments.length === 0) {
    return <EmptyState title="No payments" hint="Payments will appear here after the first checkout." />;
  }

  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Reference</th>
          <th>Provider</th>
          <th>Status</th>
          <th>Amount</th>
          <th>Customer</th>
          <th>Created</th>
        </tr>
      </thead>
      <tbody>
        {payments.map((p, i) => (
          <tr key={p?.id ?? i}>
            <td>{p?.reference ?? p?.id ?? "—"}</td>
            <td>{p?.provider ?? "—"}</td>
            <td>
              <StatusPill status={p?.status} />
            </td>
            <td>{fmtAmount(p?.amount ?? p?.totalAmount)}</td>
            <td>
              {p?.customer?.email ||
                `${p?.customer?.firstName ?? ""} ${p?.customer?.lastName ?? ""}`.trim() ||
                p?.order?.email ||
                "—"}
            </td>
            <td>{fmtDate(p?.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* 8. Catalog */

function CatalogTab({ onNotice, onError }) {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState(null);
  const [rates, setRates] = useState(null);
  const [rateInput, setRateInput] = useState("");
  const [savingRate, setSavingRate] = useState(false);
  const [form, setForm] = useState({
    categoryId: "",
    name: "",
    slug: "",
    sku: "",
    brand: "",
    description: "",
    price: "",
    stock: "",
    currency: "NGN",
    imageUrl: "",
  });
  const [saving, setSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);

  const loadProducts = () =>
    api("/api/products/search?limit=20")
      .then((body) => setProducts(asList(body?.data)))
      .catch(() => setProducts([]));

  const loadRates = () =>
    api("/api/pricing/exchange-rates")
      .then((body) => setRates(asList(body?.data)))
      .catch(() => setRates([]));

  useEffect(() => {
    api("/api/categories")
      .then((body) => setCategories(asList(body?.data)))
      .catch(() => setCategories([]));
    loadProducts();
    loadRates();
  }, []);

  const usdRate = (() => {
    const usdRates = asList(rates).filter(
      (r) =>
        r?.sourceCurrency === "USD" &&
        r?.targetCurrency === "NGN" &&
        r?.isActive,
    );
    if (usdRates.length === 0) return null;
    return usdRates.reduce((latest, r) =>
      new Date(r.effectiveAt) > new Date(latest.effectiveAt) ? r : latest,
    );
  })();

  const updateRate = async (e) => {
    e.preventDefault();
    const rate = Number(rateInput);
    if (!Number.isFinite(rate) || rate <= 0) {
      onError("Enter a positive USD to NGN rate, e.g. 1550.");
      return;
    }
    setSavingRate(true);
    try {
      await api("/api/pricing/exchange-rates", {
        method: "POST",
        body: { sourceCurrency: "USD", targetCurrency: "NGN", rate },
      });
      onNotice("Exchange rate updated.");
      setRateInput("");
      await loadRates();
    } catch (err) {
      onError(err.message);
    } finally {
      setSavingRate(false);
    }
  };

  const setField = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const createProduct = async (e) => {
    e.preventDefault();
    if (imageUploading) {
      onError("Wait for the product image upload to finish before creating the product.");
      return;
    }
    const enteredPrice = Number(form.price);
    if (!form.categoryId || !enteredPrice) {
      onError("A category and a positive price are required.");
      return;
    }
    let price = enteredPrice;
    const source = {};
    if (form.currency === "USD") {
      if (!usdRate) {
        onError(
          "No USD to NGN exchange rate is set. Add the current rate in the Exchange rate section first.",
        );
        return;
      }
      price = Number((enteredPrice * Number(usdRate.rate)).toFixed(2));
      source.sourcePrice = enteredPrice;
      source.sourceCurrency = "USD";
    }
    const stock = form.stock === "" ? undefined : Number(form.stock);
    setSaving(true);
    try {
      await api("/api/products", {
        method: "POST",
        body: {
          categoryId: form.categoryId,
          name: form.name,
          slug: form.slug,
          sku: form.sku,
          brand: form.brand,
          description: form.description || undefined,
          price,
          ...source,
          ...(stock !== undefined ? { stock } : {}),
          imageUrl: form.imageUrl || undefined,
          isActive: true,
        },
      });
      onNotice(
        form.currency === "USD"
          ? `Product created. $${enteredPrice.toLocaleString()} converted to ${formatNaira(price)}.`
          : "Product created.",
      );
      setForm({
        categoryId: "",
        name: "",
        slug: "",
        sku: "",
        brand: "",
        description: "",
        price: "",
        stock: "",
        currency: "NGN",
        imageUrl: "",
      });
      await loadProducts();
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <h2>Exchange rate</h2>
      <form onSubmit={updateRate} className="block">
        <p className="muted state-note">
          {usdRate
            ? `Current USD to NGN rate: ${formatNaira(Number(usdRate.rate))} per $1 (effective ${fmtDate(usdRate.effectiveAt)}).`
            : "No USD to NGN rate is set yet. Products priced in dollars need it."}
        </p>
        <div className="field-row">
          <Field label="New rate (NGN per $1)">
            <input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="e.g. 1550"
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
            />
          </Field>
        </div>
        <button className="button primary" type="submit" disabled={savingRate}>
          {savingRate ? "Updating…" : "Update rate"}
        </button>
      </form>

      <h2>Create product</h2>
      <form onSubmit={createProduct} className="block">
        <div className="field-row">
          <Field label="Category *">
            <select value={form.categoryId} onChange={setField("categoryId")}>
              <option value="">Select a category…</option>
              {categories.map((c) => (
                <option key={c?.id ?? c?.name} value={c?.id}>
                  {c?.name ?? "Unnamed category"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Name *">
            <input value={form.name} onChange={setField("name")} />
          </Field>
          <Field label="Slug *">
            <input value={form.slug} onChange={setField("slug")} />
          </Field>
        </div>
        <div className="field-row">
          <Field label="SKU *">
            <input value={form.sku} onChange={setField("sku")} />
          </Field>
          <Field label="Brand *">
            <input value={form.brand} onChange={setField("brand")} />
          </Field>
          <Field label={form.currency === "USD" ? "Price ($) *" : "Price (₦) *"}>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.price}
              onChange={setField("price")}
            />
          </Field>
          <Field label="Price currency">
            <select value={form.currency} onChange={setField("currency")}>
              <option value="NGN">NGN (Naira)</option>
              <option value="USD">USD (Dollar)</option>
            </select>
          </Field>
          <Field label="Stock">
            <input
              type="number"
              min="0"
              step="1"
              value={form.stock}
              onChange={setField("stock")}
            />
          </Field>
        </div>
        {form.currency === "USD" && (
          <p className="muted state-note">
            {usdRate
              ? `Saves as ${formatNaira(Number(form.price || 0) * Number(usdRate.rate))} at ${formatNaira(Number(usdRate.rate))} per $1.`
              : "Set a USD to NGN rate above before saving."}
          </p>
        )}
        <Field label="Description">
          <textarea
            rows={3}
            value={form.description}
            onChange={setField("description")}
          />
        </Field>
        <ImageUpload
          label="Product image"
          value={form.imageUrl}
          onChange={setField("imageUrl")}
          resetKey="create-product"
          onBusyChange={setImageUploading}
        />
        <button className="button primary" type="submit" disabled={saving || imageUploading}>
          {saving ? "Creating…" : imageUploading ? "Uploading image…" : "Create product"}
        </button>
      </form>

      <h2>Products</h2>
      {products === null ? (
        <Spinner />
      ) : products.length === 0 ? (
        <p className="muted">No products found.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>SKU</th>
              <th>Brand</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Active</th>
              <th>Image</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p, i) => (
              <tr key={p?.id ?? i}>
                <td>{p?.name ?? "—"}</td>
                <td>{p?.sku ?? "—"}</td>
                <td>{p?.brand ?? "—"}</td>
                <td>{fmtAmount(p?.price)}</td>
                <td>{p?.stock ?? 0}</td>
                <td>{p?.isActive ? "Yes" : "No"}</td>
                <td>
                  <ProductImageCell
                    product={p}
                    onDone={() => {
                      onNotice(`Image updated for ${p?.name ?? "product"}.`);
                      loadProducts();
                    }}
                    onError={onError}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* 9. Content */

// Inline upload control for a product row: picks a file, uploads it, then
// PATCHes the product's imageUrl.
function ProductImageCell({ product, onDone, onError }) {
  const fileInput = useRef(null);
  const [busy, setBusy] = useState(false);

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !product?.id) return;
    setBusy(true);
    let uploadedUrl = null;
    try {
      const url = await uploadImage(file);
      if (!url) throw new Error("Upload did not return an image URL");
      uploadedUrl = url;
      await api(`/api/products/${product.id}`, {
        method: "PUT",
        body: { imageUrl: url },
      });
      onDone();
    } catch (err) {
      // The image was uploaded but the product update failed: remove the
      // orphaned public object so it is not left without a catalog reference.
      if (uploadedUrl) {
        api("/api/uploads", { method: "DELETE", body: { url: uploadedUrl } }).catch(() => undefined);
      }
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="image-cell">
      {product?.imageUrl && (
        <img
          src={product.imageUrl}
          alt=""
          width={28}
          height={28}
          style={{ objectFit: "contain", verticalAlign: "middle", marginRight: 6 }}
        />
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
        style={{ display: "none" }}
        onChange={pick}
      />
      <button
        type="button"
        className="button secondary"
        disabled={busy}
        onClick={() => fileInput.current?.click()}
      >
        {busy ? "Uploading…" : "Set image"}
      </button>
    </span>
  );
}

function ContentTab({ onNotice, onError }) {
  const [banner, setBanner] = useState({
    title: "",
    imageUrl: "",
    subtitle: "",
    linkUrl: "",
    sortOrder: "",
    isActive: true,
  });
  const [faq, setFaq] = useState({
    question: "",
    answer: "",
    category: "",
    sortOrder: "",
    isPublished: true,
  });
  const [page, setPage] = useState({
    slug: "",
    title: "",
    content: "",
    seoTitle: "",
    seoDescription: "",
    status: "DRAFT",
  });
  const [saving, setSaving] = useState("");
  const [bannerImageUploading, setBannerImageUploading] = useState(false);

  const setIn = (setter) => (key) => (e) =>
    setter((f) => ({
      ...f,
      [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value,
    }));
  const setBannerField = setIn(setBanner);
  const setFaqField = setIn(setFaq);
  const setPageField = setIn(setPage);

  const submit = async (kind, path, body, reset) => {
    setSaving(kind);
    try {
      await api(path, { method: "POST", body });
      onNotice(`${kind} created.`);
      reset();
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving("");
    }
  };

  const createBanner = (e) => {
    e.preventDefault();
    if (bannerImageUploading) {
      onError("Wait for the banner image upload to finish before creating the banner.");
      return;
    }
    submit(
      "Banner",
      "/api/storefront/admin/banners",
      {
        title: banner.title,
        imageUrl: banner.imageUrl,
        ...(banner.subtitle ? { subtitle: banner.subtitle } : {}),
        ...(banner.linkUrl ? { linkUrl: banner.linkUrl } : {}),
        ...(banner.sortOrder !== "" ? { sortOrder: Number(banner.sortOrder) } : {}),
        isActive: banner.isActive,
      },
      () =>
        setBanner({
          title: "",
          imageUrl: "",
          subtitle: "",
          linkUrl: "",
          sortOrder: "",
          isActive: true,
        }),
    );
  };

  const createFaq = (e) => {
    e.preventDefault();
    submit(
      "FAQ",
      "/api/storefront/admin/faqs",
      {
        question: faq.question,
        answer: faq.answer,
        ...(faq.category ? { category: faq.category } : {}),
        ...(faq.sortOrder !== "" ? { sortOrder: Number(faq.sortOrder) } : {}),
        isPublished: faq.isPublished,
      },
      () =>
        setFaq({
          question: "",
          answer: "",
          category: "",
          sortOrder: "",
          isPublished: true,
        }),
    );
  };

  const createPage = (e) => {
    e.preventDefault();
    submit(
      "Page",
      "/api/storefront/admin/pages",
      {
        slug: page.slug,
        title: page.title,
        content: page.content,
        ...(page.seoTitle ? { seoTitle: page.seoTitle } : {}),
        ...(page.seoDescription ? { seoDescription: page.seoDescription } : {}),
        status: page.status,
      },
      () =>
        setPage({
          slug: "",
          title: "",
          content: "",
          seoTitle: "",
          seoDescription: "",
          status: "DRAFT",
        }),
    );
  };

  return (
    <section>
      <h2>Banner</h2>
      <form onSubmit={createBanner} className="block">
        <div className="field-row">
          <Field label="Title *">
            <input value={banner.title} onChange={setBannerField("title")} />
          </Field>
          <ImageUpload
            label="Image URL *"
            value={banner.imageUrl}
            onChange={setBannerField("imageUrl")}
            resetKey="banner-form"
            onBusyChange={setBannerImageUploading}
          />
        </div>
        <div className="field-row">
          <Field label="Subtitle">
            <input
              value={banner.subtitle}
              onChange={setBannerField("subtitle")}
            />
          </Field>
          <Field label="Link URL">
            <input
              value={banner.linkUrl}
              onChange={setBannerField("linkUrl")}
            />
          </Field>
          <Field label="Sort order">
            <input
              type="number"
              step="1"
              value={banner.sortOrder}
              onChange={setBannerField("sortOrder")}
            />
          </Field>
          <Field label="Active">
            <input
              type="checkbox"
              checked={banner.isActive}
              onChange={setBannerField("isActive")}
            />
          </Field>
        </div>
        <button className="button primary" type="submit" disabled={saving === "Banner" || bannerImageUploading}>
          {saving === "Banner" ? "Creating…" : bannerImageUploading ? "Uploading image…" : "Create banner"}
        </button>
      </form>

      <h2>FAQ</h2>
      <form onSubmit={createFaq} className="block">
        <Field label="Question *">
          <input value={faq.question} onChange={setFaqField("question")} />
        </Field>
        <Field label="Answer *">
          <textarea rows={3} value={faq.answer} onChange={setFaqField("answer")} />
        </Field>
        <div className="field-row">
          <Field label="Category">
            <input value={faq.category} onChange={setFaqField("category")} />
          </Field>
          <Field label="Sort order">
            <input
              type="number"
              step="1"
              value={faq.sortOrder}
              onChange={setFaqField("sortOrder")}
            />
          </Field>
          <Field label="Published">
            <input
              type="checkbox"
              checked={faq.isPublished}
              onChange={setFaqField("isPublished")}
            />
          </Field>
        </div>
        <button className="button primary" type="submit" disabled={saving === "FAQ"}>
          {saving === "FAQ" ? "Creating…" : "Create FAQ"}
        </button>
      </form>

      <h2>Content page</h2>
      <form onSubmit={createPage} className="block">
        <div className="field-row">
          <Field label="Slug *">
            <input value={page.slug} onChange={setPageField("slug")} />
          </Field>
          <Field label="Title *">
            <input value={page.title} onChange={setPageField("title")} />
          </Field>
          <Field label="Status">
            <select value={page.status} onChange={setPageField("status")}>
              <option value="DRAFT">DRAFT</option>
              <option value="PUBLISHED">PUBLISHED</option>
            </select>
          </Field>
        </div>
        <Field label="Content *">
          <textarea
            rows={5}
            value={page.content}
            onChange={setPageField("content")}
          />
        </Field>
        <div className="field-row">
          <Field label="SEO title">
            <input value={page.seoTitle} onChange={setPageField("seoTitle")} />
          </Field>
          <Field label="SEO description">
            <input
              value={page.seoDescription}
              onChange={setPageField("seoDescription")}
            />
          </Field>
        </div>
        <button className="button primary" type="submit" disabled={saving === "Page"}>
          {saving === "Page" ? "Creating…" : "Create page"}
        </button>
      </form>
    </section>
  );
}

/* 10. Categories */

const EMPTY_CATEGORY_FORM = {
  id: null,
  name: "",
  slug: "",
  description: "",
  imageUrl: "",
  parentId: "",
  sortOrder: "0",
  isActive: true,
};

function CategoriesTab({ onNotice, onError }) {
  const [categories, setCategories] = useState(null);
  const [form, setForm] = useState(EMPTY_CATEGORY_FORM);
  const [saving, setSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  // Changes whenever the edited record or form generation changes, so a pending
  // upload started for one category cannot overwrite another category's image.
  const [formGeneration, setFormGeneration] = useState(0);
  const nextFormGeneration = () => setFormGeneration((g) => g + 1);

  const loadCategories = () =>
    api("/api/categories")
      .then((body) => setCategories(asList(body?.data)))
      .catch((err) => {
        setCategories([]);
        onError(err.message);
      });

  useEffect(() => {
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setField = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const parentName = (parentId) =>
    categories?.find((c) => c.id === parentId)?.name ?? "—";

  const startEdit = (category) => {
    nextFormGeneration();
    setForm({
      id: category.id,
      name: category.name ?? "",
      slug: category.slug ?? "",
      description: category.description ?? "",
      imageUrl: category.imageUrl ?? "",
      parentId: category.parentId ?? "",
      sortOrder: String(category.sortOrder ?? 0),
      isActive: Boolean(category.isActive),
    });
    onNotice(`Editing "${category.name}".`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitCategory = async (e) => {
    e.preventDefault();
    if (imageUploading) {
      onError("Wait for the image upload to finish before saving the category.");
      return;
    }
    if (!form.name.trim() || !form.slug.trim()) {
      onError("Category name and slug are required.");
      return;
    }
    const sortOrder = Number(form.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      onError("Sort order must be a non-negative integer.");
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        slug: form.slug.trim(),
        description: form.description || null,
        imageUrl: form.imageUrl || null,
        parentId: form.parentId || null,
        sortOrder,
        isActive: form.isActive,
      };
      if (form.id) {
        await api(`/api/categories/${form.id}`, { method: "PUT", body });
        onNotice("Category updated.");
      } else {
        await api("/api/categories", { method: "POST", body });
        onNotice("Category created.");
      }
      setForm(EMPTY_CATEGORY_FORM);
      nextFormGeneration();
      await loadCategories();
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deactivateCategory = async (category) => {
    if (
      !window.confirm(
        `Deactivate "${category.name}"? It will no longer appear on the storefront.`,
      )
    ) {
      return;
    }
    try {
      await api(`/api/categories/${category.id}`, { method: "DELETE" });
      onNotice("Category deactivated.");
      await loadCategories();
    } catch (err) {
      onError(err.message);
    }
  };

  const isEditing = Boolean(form.id);

  return (
    <section>
      <h2>{isEditing ? `Edit category` : "Create category"}</h2>
      <form onSubmit={submitCategory} className="block">
        <div className="field-row">
          <Field label="Name *">
            <input value={form.name} onChange={setField("name")} />
          </Field>
          <Field label="Slug *">
            <input value={form.slug} onChange={setField("slug")} />
          </Field>
          <Field label="Parent category">
            <select value={form.parentId} onChange={setField("parentId")}>
              <option value="">None (top level)</option>
              {asList(categories)
                .filter((c) => c.id !== form.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </Field>
        </div>
        <div className="field-row">
          <ImageUpload
            label="Image URL"
            value={form.imageUrl}
            onChange={setField("imageUrl")}
            resetKey={`category-${form.id ?? "new"}-${formGeneration}`}
            onBusyChange={setImageUploading}
          />
          <Field label="Sort order">
            <input
              type="number"
              min="0"
              step="1"
              value={form.sortOrder}
              onChange={setField("sortOrder")}
            />
          </Field>
          <Field label="Active">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm((f) => ({ ...f, isActive: e.target.checked }))
              }
            />
          </Field>
        </div>
        <Field label="Description">
          <textarea
            rows={2}
            value={form.description}
            onChange={setField("description")}
          />
        </Field>
        <button className="button primary" type="submit" disabled={saving || imageUploading}>
          {saving ? "Saving…" : imageUploading ? "Uploading image…" : isEditing ? "Save changes" : "Create category"}
        </button>
        {isEditing && (
          <button
            type="button"
            className="button"
            style={{ marginLeft: 8 }}
            onClick={() => {
              nextFormGeneration();
              setForm(EMPTY_CATEGORY_FORM);
            }}
          >
            Cancel edit
          </button>
        )}
      </form>

      <h2>All categories</h2>
      {categories === null ? (
        <Spinner />
      ) : categories.length === 0 ? (
        <p className="muted">No categories yet. Create the first one above.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Slug</th>
              <th>Parent</th>
              <th>Sort</th>
              <th>Active</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c, i) => (
              <tr key={c?.id ?? i}>
                <td>{c?.name ?? "—"}</td>
                <td>{c?.slug ?? "—"}</td>
                <td>{parentName(c?.parentId)}</td>
                <td>{c?.sortOrder ?? 0}</td>
                <td>{c?.isActive ? "Yes" : "No"}</td>
                <td>
                  <button
                    type="button"
                    className="button"
                    onClick={() => startEdit(c)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="button"
                    style={{ marginLeft: 8 }}
                    onClick={() => deactivateCategory(c)}
                  >
                    Deactivate
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
