import nodemailer from "nodemailer";

export async function sendPromoOrderConfirmationEmail({ to, orderId, quantity }) {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim();

  if (!host || ![465, 587].includes(port) || !user || !password || !from) {
    throw new Error("Promo confirmation email SMTP settings are incomplete.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass: password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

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
