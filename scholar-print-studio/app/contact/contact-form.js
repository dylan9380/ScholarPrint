"use client";

import { useState } from "react";

export default function ContactForm() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submitInquiry(event) {
    event.preventDefault();
    setError("");
    setSending(true);

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          email: formData.get("email"),
          topic: formData.get("topic"),
          orderNumber: formData.get("orderNumber"),
          message: formData.get("message"),
          website: formData.get("website"),
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Could not send your inquiry.");
        return;
      }

      form.reset();
      setSent(true);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send your inquiry."
      );
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <section
        className="rounded-xl border border-[#C5D8CE] bg-[#EDF4F0] p-6 sm:p-8"
        aria-live="polite"
      >
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#234736]">
          Inquiry received
        </p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-[#1F2421]">
          Thanks — we&apos;ll get back to you.
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#5C615E]">
          Your message was sent directly to our team. Keep an eye on the email
          address you provided.
        </p>
        <button
          type="button"
          className="mt-5 font-display text-sm font-semibold text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 hover:text-[#C4452B]"
          onClick={() => setSent(false)}
        >
          Send another inquiry
        </button>
      </section>
    );
  }

  return (
    <form
      onSubmit={submitInquiry}
      className="rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="field-label">
            Name
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            className="field-input"
            autoComplete="name"
            maxLength={120}
            required
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="field-label">
            Email
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            className="field-input"
            autoComplete="email"
            maxLength={254}
            required
          />
        </div>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-topic" className="field-label">
            What can we help with?
          </label>
          <select
            id="contact-topic"
            name="topic"
            className="field-input"
            defaultValue="Poster order"
            required
          >
            <option>Poster order</option>
            <option>Conference or class pricing</option>
            <option>Onsite event printing</option>
            <option>General question</option>
          </select>
        </div>
        <div>
          <label htmlFor="contact-order" className="field-label">
            Order number <span className="normal-case">(optional)</span>
          </label>
          <input
            id="contact-order"
            name="orderNumber"
            type="text"
            className="field-input"
            maxLength={120}
          />
        </div>
      </div>

      <div className="mt-5">
        <label htmlFor="contact-message" className="field-label">
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          className="field-input min-h-36"
          maxLength={4000}
          placeholder="Tell us what you need, including dates or poster quantities if relevant."
          required
        />
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex="-1" />
      </div>

      {error && (
        <p className="mt-4 text-sm font-semibold text-[#B93825]" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="btn-primary mt-5"
        disabled={sending}
      >
        {sending ? "Sending…" : "Send inquiry"}
        {!sending && <span aria-hidden="true">→</span>}
      </button>
    </form>
  );
}
