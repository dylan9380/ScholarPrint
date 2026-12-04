"use client";

import { useState } from "react";
import {
  getOrderStatusLabel,
  ORDER_PROGRESS_STATUSES,
} from "@/lib/order-status";

export default function AdminOrderStatusControl({ order }) {
  const [status, setStatus] = useState(order.status);
  const [selectedStatus, setSelectedStatus] = useState(order.status);
  const [saving, setSaving] = useState(false);
  const [retryingEmail, setRetryingEmail] = useState(false);
  const [emailRetryNeeded, setEmailRetryNeeded] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  async function submitUpdate(event) {
    event.preventDefault();
    if (selectedStatus === status || saving) return;
    await saveStatus(selectedStatus, false);
  }

  async function retryEmail() {
    if (saving) return;
    await saveStatus(status, true);
  }

  async function saveStatus(nextStatus, retryNotification) {
    setSaving(true);
    setRetryingEmail(retryNotification);
    setMessage("");
    setMessageIsError(false);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          retryNotification,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "The order status could not be updated.");
      }

      setStatus(result.status);
      setSelectedStatus(result.status);
      setEmailRetryNeeded(!result.notificationSent);
      if (result.notificationSent) {
        setMessage(`Status updated to ${getOrderStatusLabel(result.status, order)}. Customer email sent.`);
      } else {
        setMessage(
          `Status saved, but the customer email was not sent: ${
            result.notificationError || "Unknown email error."
          }`
        );
        setMessageIsError(true);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The order status could not be updated.");
      setMessageIsError(true);
    } finally {
      setSaving(false);
      setRetryingEmail(false);
    }
  }

  const statusOptions = ORDER_PROGRESS_STATUSES.some(
    (option) => option.value === status
  )
    ? ORDER_PROGRESS_STATUSES
    : [
        { value: status, label: getOrderStatusLabel(status, order) },
        ...ORDER_PROGRESS_STATUSES,
      ];

  return (
    <div className="mt-4 border-t border-ink/10 pt-4">
      <form onSubmit={submitUpdate} className="flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor={`order-status-${order.id}`}
            className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink/50"
          >
            Order status
          </label>
          <select
            id={`order-status-${order.id}`}
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(event.target.value)}
            disabled={saving}
            className="field-input min-w-56"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={saving || selectedStatus === status}
          className="btn-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving && !retryingEmail ? "Saving…" : "Update status"}
        </button>
        {emailRetryNeeded && (
          <button
            type="button"
            onClick={retryEmail}
            disabled={saving}
            className="border border-ink/25 px-4 py-2 text-sm disabled:opacity-50"
          >
            {retryingEmail ? "Retrying…" : "Retry customer email"}
          </button>
        )}
      </form>
      {message && (
        <p
          className={`mt-3 text-sm ${messageIsError ? "text-proofred" : "text-ink/70"}`}
          role={messageIsError ? "alert" : "status"}
        >
          {message}
        </p>
      )}
    </div>
  );
}
