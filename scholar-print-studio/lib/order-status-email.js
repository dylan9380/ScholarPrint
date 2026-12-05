import { createSmtpTransporter } from "@/lib/smtp-transporter";
import { escapeEmailHtml, renderBrandedEmail } from "@/lib/branded-email";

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
  const safeTitle = escapeEmailHtml(orderTitle);
  const safeStatus = escapeEmailHtml(statusLabel);
  const safeOrderId = escapeEmailHtml(orderId);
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
  const contentHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;border:1px solid #E2DDD5;background-color:#FAF9F6;">
      <tr>
        <td style="padding:18px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="padding:0 0 14px;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
                CURRENT ORDER STATUS
              </td>
              <td align="right" style="padding:0 0 14px;">
                <span style="display:inline-block;padding:6px 10px;background-color:#F9E8E3;color:#8B3320;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;">
                  ${safeStatus}
                </span>
              </td>
            </tr>
            <tr>
              <td colspan="2" style="border-top:1px solid #E2DDD5;padding-top:14px;">
                <p style="margin:0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
                  POSTER
                </p>
                <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:1.5;">
                  ${safeTitle}
                </p>
              </td>
            </tr>
            <tr>
              <td colspan="2" style="padding-top:14px;">
                <p style="margin:0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
                  ORDER NUMBER
                </p>
                <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;">
                  ${safeOrderId}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;
  const html = renderBrandedEmail({
    preheader: `Order update: ${statusLabel}`,
    eyebrow: "Order progress",
    title: "A new update on your poster.",
    intro: "There’s a new update on your print. Here are the latest details.",
    contentHtml,
    actionUrl: dashboardUrl,
    actionLabel: "View your order",
    footerNote: "You’re receiving this email because the status of your poster order changed.",
  });

  await transporter.sendMail({ from, to, subject, text, html });
}
