"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CONFERENCE_PLEDGE_TIERS,
  getConferencePledgeTier,
} from "@/lib/checkout-pricing";
import { formatCAD } from "@/lib/format-currency";

export default function ConferenceCodeManager() {
  const [promotions, setPromotions] = useState([]);
  const [conferenceName, setConferenceName] = useState("");
  const [pledgedQuantity, setPledgedQuantity] = useState("10");
  const [createdCode, setCreatedCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingIds, setUpdatingIds] = useState(() => new Set());
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedTier = useMemo(
    () => getConferencePledgeTier(Number(pledgedQuantity)),
    [pledgedQuantity]
  );
  const sortedPromotions = useMemo(
    () =>
      [...promotions].sort(
        (a, b) =>
          Number(b.active) - Number(a.active) ||
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [promotions]
  );
  const activeCodeCount = promotions.filter((promotion) => promotion.active).length;

  useEffect(() => {
    let cancelled = false;
    fetchPromotions()
      .then((items) => {
        if (!cancelled) setPromotions(items);
      })
      .catch((error) => {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "Could not load conference codes.");
          setMessageIsError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function fetchPromotions() {
    const response = await fetch("/api/admin/conference-promos");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load conference codes.");
    return result.promotions;
  }

  async function createCode(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    setMessageIsError(false);
    setCreatedCode("");
    setCopied(false);

    try {
      const response = await fetch("/api/admin/conference-promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conferenceName,
          pledgedQuantity: Number(pledgedQuantity),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create the conference code.");

      setPromotions((current) => [result.promotion, ...current]);
      setCreatedCode(result.promotion.code);
      setConferenceName("");
      setMessage("Conference code created. Share it only with the pledged event.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create the conference code.");
      setMessageIsError(true);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(promotion) {
    if (updatingIds.has(promotion.id)) return;
    setUpdatingIds((current) => new Set(current).add(promotion.id));
    setMessage("");
    setMessageIsError(false);
    try {
      const response = await fetch("/api/admin/conference-promos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: promotion.id, active: !promotion.active }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update the conference code.");

      setPromotions((current) =>
        current.map((item) =>
          item.id === promotion.id ? result.promotion : item
        )
      );
      setMessage(result.promotion.active ? "Conference code reactivated." : "Conference code deactivated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update the conference code.");
      setMessageIsError(true);
    } finally {
      setUpdatingIds((current) => {
        const next = new Set(current);
        next.delete(promotion.id);
        return next;
      });
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(createdCode);
      setCopied(true);
    } catch {
      setMessage("Could not copy the code automatically. Select and copy it instead.");
      setMessageIsError(true);
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-[#E2DDD5] bg-white p-5 shadow-sm sm:p-7">
        <h2 className="font-display text-xl font-semibold">Create a pledge code</h2>
        <p className="mt-2 text-sm text-ink/60">
          Codes apply to each attendee&apos;s order after you confirm the event&apos;s total pledge.
          Full delivery addresses are still collected securely in Stripe checkout.
        </p>

        <form onSubmit={createCode} className="mt-6 grid gap-5 md:grid-cols-[1fr_180px_auto] md:items-end">
          <div>
            <label htmlFor="conference-name" className="field-label">Conference name</label>
            <input
              id="conference-name"
              className="field-input"
              value={conferenceName}
              onChange={(event) => setConferenceName(event.target.value)}
              maxLength={120}
              required
            />
          </div>
          <div>
            <label htmlFor="pledge-quantity" className="field-label">Pledged posters</label>
            <input
              id="pledge-quantity"
              type="number"
              min={10}
              max={100000}
              step={1}
              className="field-input"
              value={pledgedQuantity}
              onChange={(event) => setPledgedQuantity(event.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-primary" disabled={saving || !selectedTier}>
            {saving ? "Creating…" : "Create code"}
          </button>
        </form>

        <p className="mt-3 text-sm text-ink/60" aria-live="polite">
          {selectedTier
            ? `Pledge tier: ${selectedTier.minimumPledge}–${selectedTier.maximumPledge ?? "more"} posters · ${formatCAD(selectedTier.unitPriceCents)} per poster`
            : "Pledges of 10 or more posters qualify for conference pricing."}
        </p>

        {createdCode && (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <p className="font-mono text-lg font-semibold tracking-wider text-emerald-950">
              {createdCode}
            </p>
            <button type="button" className="proof-control" onClick={copyCode}>
              {copied ? "Copied" : "Copy code"}
            </button>
          </div>
        )}
        {message && (
          <p className={`mt-4 text-sm ${messageIsError ? "text-proofred" : "text-ink/70"}`} role={messageIsError ? "alert" : "status"}>
            {message}
          </p>
        )}
      </section>

      <section>
        <h2 className="font-display text-xl font-semibold">Pledge rate schedule</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CONFERENCE_PLEDGE_TIERS.map((tier) => (
            <div key={tier.minimumPledge} className="rounded-lg border border-[#E2DDD5] bg-[#FAF9F6] p-4">
              <p className="font-mono text-xs uppercase tracking-wider text-ink/55">
                {tier.minimumPledge}–{tier.maximumPledge ?? "∞"} posters pledged
              </p>
              <p className="mt-2 font-display text-2xl font-semibold">
                {formatCAD(tier.unitPriceCents)}
              </p>
              <p className="text-xs text-ink/55">per poster</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Current conference codes</h2>
            <p className="mt-1 text-sm text-ink/60">
              {activeCodeCount} active · {promotions.length} total tracked
            </p>
          </div>
        </div>
        {loading ? (
          <p className="mt-3 text-sm text-ink/60" role="status">Loading conference codes…</p>
        ) : promotions.length === 0 ? (
          <p className="mt-3 rounded-lg border border-[#E2DDD5] bg-white p-4 text-sm text-ink/60">
            No conference pledge codes have been created yet.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {sortedPromotions.map((promotion) => (
              <article key={promotion.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E2DDD5] bg-white p-4 shadow-sm">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm font-semibold tracking-wider">{promotion.code}</p>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                        promotion.active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                          : "border-stone-200 bg-stone-100 text-stone-600"
                      }`}
                    >
                      {promotion.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm">{promotion.conference_name}</p>
                  <p className="mt-1 text-xs text-ink/55">
                    {promotion.pledged_quantity} pledged · {formatCAD(promotion.unit_price_cents)} each
                  </p>
                  <p className="mt-1 text-[11px] text-ink/45">
                    Created{" "}
                    {new Date(promotion.created_at).toLocaleDateString("en-CA", {
                      timeZone: "America/Toronto",
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  className={promotion.active ? "proof-control" : "proof-control proof-control--active"}
                  disabled={updatingIds.has(promotion.id)}
                  aria-label={`${promotion.active ? "Deactivate" : "Reactivate"} conference code ${promotion.code}`}
                  onClick={() => toggleActive(promotion)}
                >
                  {updatingIds.has(promotion.id)
                    ? "Updating…"
                    : promotion.active
                      ? "Deactivate now"
                      : "Reactivate"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
