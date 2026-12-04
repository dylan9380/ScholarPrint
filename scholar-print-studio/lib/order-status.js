export const ORDER_STATUS_LABELS = {
  awaiting_payment: "Awaiting payment",
  payment_failed: "Payment failed",
  payment_expired: "Payment expired",
  address_review: "Delivery address review",
  submitted: "Submitted",
  received: "Received",
  printing: "Printing",
  ready: "Ready for pickup",
  shipped: "On its way",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const ORDER_PROGRESS_STATUSES = [
  { value: "submitted", label: "Submitted" },
  { value: "address_review", label: "Delivery address review" },
  { value: "received", label: "Received" },
  { value: "printing", label: "Printing" },
  { value: "ready", label: "Ready for pickup" },
  { value: "shipped", label: "On its way" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export function getOrderStatusLabel(status, order = {}) {
  if (status === "ready" && order.conference) {
    return "Ready for conference delivery";
  }
  return ORDER_STATUS_LABELS[status] ?? status;
}
