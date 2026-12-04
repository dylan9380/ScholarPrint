import { createSmtpTransporter } from "@/lib/smtp-transporter";

export async function sendPromoOrderConfirmationEmail({ to, orderId, quantity }) {
  const { from, transporter } = createSmtpTransporter();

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
  const html = `
    <div style="font-family: Arial, sans-serif; color: #121212; line-height: 1.6;">
      <h1 style="font-size: 22px;">Your poster order is confirmed</h1>
      <p><strong>PRINTING: Full colour.</strong></p>
      <p>Quantity: ${quantity}</p>
      <p>
        <strong>Pickup location:</strong> PAS Lounge, 3rd Floor,
        University of Waterloo campus.<br />
        <strong>Pickup time:</strong> Sunday, December 6th, 2026, 4:00 p.m. to 8:00 p.m.
      </p>
      <p>Order confirmation number: <strong>${orderId}</strong></p>
    </div>
  `;

  await transporter.sendMail({ from, to, subject, text, html });
}
