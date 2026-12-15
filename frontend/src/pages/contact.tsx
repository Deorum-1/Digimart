import { useState } from "react";
import { api } from "@/lib/api";
import { ErrorNote, Field, SuccessNote } from "@/components/ui";

export default function Contact({ intent = "contact" }: any) {
  const isQuote = intent === "quote";
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const update = (key: string) => (event: any) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event: any) => {
    event.preventDefault();
    setError("");
    try {
      await api("/api/operations/enquiries", {
        method: "POST",
        body: {
          name: form.name,
          email: form.email,
          phone: form.phone || undefined,
          subject: form.subject,
          message: form.message,
        },
      });
      setSent(true);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <main className="container section narrow">
      <span className="eyebrow">{isQuote ? "Procurement desk" : "Contact"}</span>
      <h1>{isQuote ? "Request a B2B quotation" : "Get in touch"}</h1>
      <p className="muted">
        {isQuote
          ? "Tell us the products, quantities and delivery location. Our procurement team responds with a tailored quotation."
          : "Questions about products, orders or support — send us a message."}
      </p>
      {sent ? (
        <div className="panel">
          <SuccessNote>Thank you. Your message has been received and routed to the right team.</SuccessNote>
        </div>
      ) : (
        <form onSubmit={submit} className="panel">
          <div className="field-row">
            <Field label="Full name">
              <input required value={form.name} onChange={update("name")} />
            </Field>
            <Field label="Email">
              <input type="email" required value={form.email} onChange={update("email")} />
            </Field>
          </div>
          <div className="field-row">
            <Field label="Phone">
              <input value={form.phone} onChange={update("phone")} />
            </Field>
            <Field label="Subject">
              <input required value={form.subject} onChange={update("subject")}
                placeholder={isQuote ? "e.g. 40× Catalyst 9300 switches" : "How can we help?"} />
            </Field>
          </div>
          <Field label="Message">
            <textarea required rows={6} value={form.message} onChange={update("message")} />
          </Field>
          <ErrorNote error={error} />
          <button className="button primary" type="submit">
            {isQuote ? "Submit quote request" : "Send message"}
          </button>
        </form>
      )}
    </main>
  );
}
