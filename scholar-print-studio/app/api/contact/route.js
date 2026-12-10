import { NextResponse } from "next/server";
import { createSmtpTransporter } from "@/lib/smtp-transporter";
import { escapeEmailHtml, renderBrandedEmail } from "@/lib/branded-email";

function errorResponse(message, status) {
  return NextResponse.json({ error: message }, { status });
}

function cleanString(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export async function POST(request) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("Enter your name, email, and message.", 400);
  }

  if (!payload || typeof payload !== "object") {
    return errorResponse("Enter your name, email, and message.", 400);
  }

  if (cleanString(payload.website, 200)) {
    return NextResponse.json({ received: true }, { status: 201 });
  }

  const name = cleanString(payload.name, 120);
  const email = cleanString(payload.email, 254);
  const topic = cleanString(payload.topic, 120);
  const orderNumber = cleanString(payload.orderNumber, 120);
  const message = cleanString(payload.message, 4000);

  if (!name || !email || !topic || !message) {
    return errorResponse("Enter your name, email, and message.", 400);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse("Enter a valid email address.", 400);
  }

  const safeName = escapeEmailHtml(name);
  const safeEmail = escapeEmailHtml(email);
  const safeTopic = escapeEmailHtml(topic);
  const safeOrderNumber = escapeEmailHtml(orderNumber);
  const safeMessage = escapeEmailHtml(message).replace(/\r?\n/g, "<br />");
  const text = [
    "New Scholar Print Studio website inquiry",
    "",
    `Name: ${name}`,
    `Email: ${email}`,
    `Topic: ${topic}`,
    ...(orderNumber ? [`Order number: ${orderNumber}`] : []),
    "",
    "Message:",
    message,
  ].join("\n");

  const contentHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;border:1px solid #E2DDD5;background-color:#FAF9F6;">
      <tr>
        <td style="padding:18px 20px;">
          <p style="margin:0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">FROM</p>
          <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;">${safeName}</p>
          <p style="margin:3px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:13px;"><a href="mailto:${safeEmail}" style="color:#D95338;">${safeEmail}</a></p>

          <p style="margin:16px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">TOPIC</p>
          <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:13px;">${safeTopic}</p>

          ${orderNumber ? `
            <p style="margin:16px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">ORDER NUMBER</p>
            <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:13px;">${safeOrderNumber}</p>
          ` : ""}

          <p style="margin:16px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:1.5px;">MESSAGE</p>
          <p style="margin:5px 0 0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;">${safeMessage}</p>
        </td>
      </tr>
    </table>
  `;

  try {
    const { from, transporter } = createSmtpTransporter();
    await transporter.sendMail({
      from,
      to: "support@scholarprint.ca",
      replyTo: email,
      subject: `Website inquiry: ${topic} — ${name}`,
      text,
      html: renderBrandedEmail({
        preheader: `New website inquiry from ${name}`,
        eyebrow: "New contact inquiry",
        title: topic,
        intro: `A message was sent from the Scholar Print Studio contact form.`,
        contentHtml,
        footerNote: "Reply directly to this email to respond to the inquiry.",
      }),
    });
  } catch (emailError) {
    console.error("Could not send contact inquiry", emailError);
    return errorResponse("We could not send your inquiry right now. Please try again.", 503);
  }

  return NextResponse.json({ received: true }, { status: 201 });
}
