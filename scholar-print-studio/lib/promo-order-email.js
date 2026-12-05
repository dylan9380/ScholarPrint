import { createSmtpTransporter } from "@/lib/smtp-transporter";
import { escapeEmailHtml, renderBrandedEmail } from "@/lib/branded-email";

export async function sendPromoOrderConfirmationEmail({ to, orderId, quantity }) {
  const { from, transporter } = createSmtpTransporter();
  const safeOrderId = escapeEmailHtml(orderId);
  const safeQuantity = escapeEmailHtml(quantity);

  const subject = "Your UWPsych389 poster order is confirmed";
  const text = [
    "Your poster order has been confirmed.",
    "",
    "PRINTING: Full colour.",
    `QUANTITY: ${quantity}`,
    "",
    "PICKUP LOCATION: PAS Lounge, 3rd Floor, University of Waterloo campus.",
    "PICKUP TIME: Sunday, December 6th, 2026, 4:00 p.m. to 8:00 p.m.",
    "",
    `ORDER CONFIRMATION NUMBER: ${orderId}`,
  ].join("\n");
  const contentHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;border:1px solid #C5D8CE;background-color:#E6EFEA;">
      <tr>
        <td width="62" align="center" valign="middle" bgcolor="#234736" style="padding:12px 6px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;">
          <span style="font-size:22px;font-weight:bold;line-height:1;">06</span><br />
          <span style="font-size:9px;font-weight:bold;letter-spacing:1px;">DEC</span>
        </td>
        <td style="padding:14px 16px;">
          <p style="margin:0;color:#234736;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
            PICKUP WINDOW · SUNDAY, DECEMBER 6, 2026
          </p>
          <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;line-height:1.4;">
            4:00 p.m. – 8:00 p.m.
          </p>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;border:1px solid #E2DDD5;background-color:#FAF9F6;">
      <tr>
        <td style="padding:18px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="padding-bottom:14px;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
                ORDER DETAILS
              </td>
              <td align="right" style="padding-bottom:14px;">
                <span style="display:inline-block;padding:6px 10px;background-color:#E6EFEA;color:#234736;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;">
                  CONFIRMED
                </span>
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid #E2DDD5;padding-top:12px;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:12px;">
                Printing
              </td>
              <td align="right" style="border-top:1px solid #E2DDD5;padding-top:12px;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;">
                Full colour
              </td>
            </tr>
            <tr>
              <td style="padding-top:10px;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:12px;">
                Quantity
              </td>
              <td align="right" style="padding-top:10px;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;">
                ${safeQuantity}
              </td>
            </tr>
            <tr>
              <td colspan="2" style="padding-top:14px;">
                <p style="margin:0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
                  PICKUP LOCATION
                </p>
                <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;">
                  PAS Lounge, 3rd Floor,<br />University of Waterloo campus
                </p>
              </td>
            </tr>
            <tr>
              <td colspan="2" style="padding-top:14px;">
                <p style="margin:0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">
                  ORDER CONFIRMATION NUMBER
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
    preheader: "Your full-colour poster order and pickup details are confirmed.",
    eyebrow: "Order confirmed",
    title: "Your poster is on its way to print.",
    intro: "Thanks for your order. We’ve saved your full-colour print and pickup details below.",
    contentHtml,
    footerNote: "Keep this email handy when you come to collect your poster.",
  });

  await transporter.sendMail({ from, to, subject, text, html });
}
