import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { ErrorNote, Spinner, EmptyState } from "../components/ui.jsx";

export default function Notifications() {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    api("/api/operations/notifications")
      .then((body) => setList(body?.data ?? []))
      .catch((err) => setError(err.message));
  };
  useEffect(load, []);

  const markAll = async () => {
    try {
      await api("/api/operations/notifications/read-all", { method: "PATCH" });
      load();
    } catch (err) { setError(err.message); }
  };

  const markOne = async (id) => {
    try {
      await api(`/api/operations/notifications/${id}/read`, { method: "PATCH" });
      load();
    } catch (err) { setError(err.message); }
  };

  const unread = (list ?? []).filter((n) => !n.isRead && !n.readAt).length;

  return (
    <main className="container section narrow">
      <div className="row-between">
        <h1>Notifications {unread > 0 && <span className="status-pill pending">{unread} unread</span>}</h1>
        {unread > 0 && <button type="button" className="linklike" onClick={markAll}>Mark all as read</button>}
      </div>
      <ErrorNote error={error} />
      {list === null ? <Spinner /> : list.length === 0 ? (
        <EmptyState title="No notifications" />
      ) : (
        <ul className="notification-list">
          {list.map((n) => (
            <li key={n.id} className={n.isRead || n.readAt ? "panel notification" : "panel notification unread"}>
              <div className="row-between">
                <div>
                  <strong>{n.title}</strong>
                  <p className="muted">{n.message ?? n.body}</p>
                  <small className="muted">{n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}</small>
                </div>
                {!(n.isRead || n.readAt) && (
                  <button type="button" className="linklike" onClick={() => markOne(n.id)}>Mark read</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
