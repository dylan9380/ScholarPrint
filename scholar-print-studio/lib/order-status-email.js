import { createSmtpTransporter } from "@/lib/smtp-transporter";

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendOrderStatusUpdateEmail({
  to,
  orderId,
  orderTitle,
  statusLabel,
}) {
  const { from, transporter } = createSmtpTransporter();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    throw new Error("The public site URL is not configured for order emails.");
  }
  const dashboardUrl = new URL("/dashboard", siteUrl).toString();
  const safeTitle = escapeHtml(orderTitle);
  const safeStatus = escapeHtml(statusLabel);
  const safeOrderId = escapeHtml(orderId);
  const subject = "Your poster order has been updated";
  const text = [
    "Your poster order has a progress update.",
    "",
    `Poster: ${orderTitle}`,
    `Status: ${statusLabel}`,
    `Order number: ${orderId}`,
    "",
    `View your order: ${dashboardUrl}`,
  ].join("\n");
  const html = `
    <div style="font-family: Arial, sans-serif; color: #121212; line-height: 1.6;">
      <h1 style="font-size: 22px;">Your poster order has a progress update</h1>
      <p><strong>Poster:</strong> ${safeTitle}</p>
      <p><strong>Status:</strong> ${safeStatus}</p>
      <p><strong>Order number:</strong> ${safeOrderId}</p>
      <p><a href="${escapeHtml(dashboardUrl)}">View your order</a></p>
    </div>
  `;

  await transporter.sendMail({ from, to, subject, text, html });
}
