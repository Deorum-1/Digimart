import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  EmptyState,
  ErrorNote,
  Field,
  Spinner,
  StatusPill,
  SuccessNote,
} from "@/components/ui";

const formatDateTime = (value: any) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString()
    : "";
};

const attachmentName = (attachment: any) =>
  attachment?.fileName ??
  attachment?.filename ??
  attachment?.name ??
  "Attachment";

const attachmentUrl = (attachment: any) =>
  attachment?.fileUrl ??
  attachment?.storageUrl ??
  attachment?.url ??
  attachment?.downloadUrl ??
  null;

export default function Support() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<any>(null);
  const [form, setForm] = useState({ category: "ORDER_SUPPORT", subject: "", description: "", priority: "NORMAL" });
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  const [openTicketId, setOpenTicketId] = useState<string | null>(null);
  const [ticketDetail, setTicketDetail] = useState<any>(null);
  const [messages, setMessages] = useState<any>(null);
  const [attachments, setAttachments] = useState<any>(null);
  const [threadError, setThreadError] = useState("");
  const [reply, setReply] = useState("");
  const [replying, setReplying] = useState(false);

  const loadTickets = useCallback(() => {
    if (!user) return;
    api("/api/support/mine")
      .then((body: any) => setTickets(body?.data ?? []))
      .catch(() => setTickets([]));
  }, [user]);

  useEffect(loadTickets, [loadTickets]);

  const loadThread = useCallback((ticketId: string) => {
    setMessages(null);
    setAttachments(null);
    setThreadError("");
    Promise.all([
      api(`/api/support/${ticketId}/messages`),
      api(`/api/support/${ticketId}/attachments`),
    ])
      .then(([messageBody, attachmentBody]: any) => {
        setMessages(messageBody?.data ?? []);
        setAttachments(attachmentBody?.data ?? []);
      })
      .catch((err: any) => {
        setMessages([]);
        setAttachments([]);
        setThreadError(err?.message ?? "Failed to load the conversation.");
      });
  }, []);

  const openTicket = (ticket: any) => {
    setOpenTicketId(ticket.id);
    setTicketDetail(ticket);
    setReply("");
    loadThread(ticket.id);
  };

  const closeTicket = () => {
    setOpenTicketId(null);
    setTicketDetail(null);
    setMessages(null);
    setAttachments(null);
    setThreadError("");
    setReply("");
  };

  const update = (key: string) => (event: any) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event: any) => {
    event.preventDefault();
    setError("");
    try {
      const body = await api("/api/support", { method: "POST", body: form });
      setCreated(`Ticket #${body?.data?.ticketNumber ?? ""} created.`);
      setForm({ ...form, subject: "", description: "" });
      loadTickets();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const sendReply = async (event: any) => {
    event.preventDefault();
    if (!openTicketId || !reply.trim()) return;
    setThreadError("");
    setReplying(true);
    try {
      await api(`/api/support/${openTicketId}/messages`, {
        method: "POST",
        body: { message: reply },
      });
      setReply("");
      loadThread(openTicketId);
    } catch (err: any) {
      setThreadError(err?.message ?? "Failed to send your reply.");
    } finally {
      setReplying(false);
    }
  };

  const openTicketRecord = tickets?.find((ticket: any) => ticket.id === openTicketId) ?? ticketDetail;
  const threadSubject = openTicketRecord?.subject ?? "Support ticket";
  const threadStatus = openTicketRecord?.status;

  return (
    <main className="container section narrow">
      <span className="eyebrow">Customer care</span>
      <h1>Support</h1>

      {user ? (
        <>
          {openTicketId ? (
            <section className="panel block">
              <div className="row-between">
                <div className="block">
                  <h2>{threadSubject}</h2>
                  {threadStatus && <StatusPill status={threadStatus} />}
                </div>
                <button className="linklike" type="button" onClick={closeTicket}>
                  ← Back to tickets
                </button>
              </div>

              <h3>Messages</h3>
              {messages === null ? (
                <Spinner label="Loading messages…" />
              ) : messages.length === 0 ? (
                <EmptyState
                  title="No messages yet"
                  hint="Use the reply box below to add the first message to this ticket."
                />
              ) : (
                <div className="block">
                  {messages.map((message: any) => (
                    <div key={message.id} className="block">
                      <div className="row-between">
                        <strong>{message.authorId ?? "Support"}</strong>
                        <small className="muted">{formatDateTime(message.createdAt)}</small>
                      </div>
                      <p>{message.message}</p>
                      {message.isInternal && (
                        <small className="muted">Internal note</small>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={sendReply} className="block">
                <Field label="Reply">
                  <textarea
                    rows={4}
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    placeholder="Write a reply…"
                  />
                </Field>
                <ErrorNote error={threadError} />
                <button className="button primary" type="submit" disabled={replying || !reply.trim()}>
                  {replying ? "Sending…" : "Send reply"}
                </button>
              </form>

              <h3>Attachments</h3>
              {attachments === null ? (
                <Spinner label="Loading attachments…" />
              ) : attachments.length === 0 ? (
                <p className="muted">No attachments on this ticket.</p>
              ) : (
                <table className="data-table">
                  <thead><tr><th>File</th><th>Added</th></tr></thead>
                  <tbody>
                    {attachments.map((attachment: any) => {
                      const url = attachmentUrl(attachment);
                      return (
                        <tr key={attachment.id ?? attachmentName(attachment)}>
                          <td>
                            {url ? (
                              <a href={url}>{attachmentName(attachment)}</a>
                            ) : (
                              attachmentName(attachment)
                            )}
                          </td>
                          <td>
                            <small className="muted">
                              {formatDateTime(attachment.createdAt ?? attachment.uploadedAt)}
                            </small>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
          ) : (
            <section className="section">
              <h2>Your tickets</h2>
              {tickets === null ? (
                <Spinner label="Loading tickets…" />
              ) : tickets.length === 0 ? (
                <EmptyState
                  title="No tickets yet"
                  hint="Open a ticket below and our team will get back to you."
                />
              ) : (
                <table className="data-table">
                  <thead><tr><th>Ticket</th><th>Subject</th><th>Status</th><th>Priority</th><th></th></tr></thead>
                  <tbody>
                    {tickets.map((ticket: any) => (
                      <tr key={ticket.id}>
                        <td><small>{ticket.ticketNumber ? `#${ticket.ticketNumber}` : ticket.id.slice(0, 8)}</small></td>
                        <td>{ticket.subject}</td>
                        <td><StatusPill status={ticket.status} /></td>
                        <td><StatusPill status={ticket.priority} /></td>
                        <td>
                          <button
                            className="linklike"
                            type="button"
                            onClick={() => openTicket(ticket)}
                          >
                            View thread
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          <section className="panel">
            <h2>Open a ticket</h2>
            <form onSubmit={submit}>
              <div className="field-row">
                <Field label="Category">
                  <select value={form.category} onChange={update("category")}>
                    <option value="ORDER_SUPPORT">Order support</option>
                    <option value="TECHNICAL">Technical</option>
                    <option value="WARRANTY">Warranty</option>
                    <option value="BILLING">Billing</option>
                    <option value="OTHER">Other</option>
                  </select>
                </Field>
                <Field label="Priority">
                  <select value={form.priority} onChange={update("priority")}>
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </Field>
              </div>
              <Field label="Subject">
                <input required value={form.subject} onChange={update("subject")} />
              </Field>
              <Field label="Describe the issue">
                <textarea required rows={5} value={form.description} onChange={update("description")} />
              </Field>
              <ErrorNote error={error} />
              {created && <SuccessNote>{created}</SuccessNote>}
              <button className="button primary" type="submit">Create ticket</button>
            </form>
          </section>
        </>
      ) : (
        <div className="panel">
          <p><Link href="/login">Sign in</Link> to open a support ticket and track responses.</p>
          <p className="muted">For pre-sales questions, use the <Link href="/contact">contact form</Link>.</p>
        </div>
      )}
    </main>
  );
}
