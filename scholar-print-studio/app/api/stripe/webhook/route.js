import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { normalizeCanadianPostalCode } from "@/lib/delivery";
import { isPromoCode } from "@/lib/checkout-pricing";
import { sendPromoOrderConfirmationEmail } from "@/lib/promo-order-email";

export const runtime = "nodejs";

export async function POST(request) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature) {
    return NextResponse.json({ error: "Stripe signature is missing." }, { status: 400 });
  }
  if (!webhookSecret || !process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe webhook configuration is missing." }, { status: 503 });
  }

  let event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(await request.text(), signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid Stripe webhook signature." }, { status: 400 });
  }

  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.expired"
  ) {
    return NextResponse.json({ received: true });
  }

  const session = event.data.object;
  const orderId = session.metadata?.order_id;
  if (!orderId) {
    return NextResponse.json({ error: "Checkout session has no order reference." }, { status: 400 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (configurationError) {
    return NextResponse.json({ error: configurationError.message }, { status: 503 });
  }

  const { data: order, error: orderError } = await admin
    .from("orders")
    .select("id, user_id, price_cents, quantity, shipping_cost_cents, delivery_method, delivery_postal_code, stripe_checkout_session_id, promo_code, promo_confirmation_email_status, promo_confirmation_email_updated_at")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError) {
    return NextResponse.json({ error: orderError.message }, { status: 500 });
  }
  if (!order) {
    console.error("Stripe webhook order was not found.", { eventId: event.id, orderId });
    return NextResponse.json({ error: "Stripe webhook order was not found." }, { status: 500 });
  }
  if (order.stripe_checkout_session_id !== session.id) {
    console.error("Stripe webhook session does not match the saved order.", {
      eventId: event.id,
      orderId,
    });
    return NextResponse.json(
      { error: "Stripe webhook session does not match the saved order." },
      { status: 500 }
    );
  }
  if (session.metadata?.user_id !== order.user_id) {
    return NextResponse.json({ error: "Checkout user does not match the order." }, { status: 400 });
  }

  const promoOrder = isPromoCode(order.promo_code);
  console.info("Stripe webhook matched an order.", {
    eventId: event.id,
    orderId: order.id,
    promoOrder,
    emailStatus: order.promo_confirmation_email_status,
  });

  if (event.type === "checkout.session.completed") {
    if (session.payment_status !== "paid") return NextResponse.json({ received: true });
    const shippingCents = session.shipping_cost?.amount_total ?? 0;
    if (
      session.currency !== "cad" ||
      session.amount_total !== order.price_cents + order.shipping_cost_cents ||
      shippingCents !== order.shipping_cost_cents ||
      session.metadata?.delivery_method !== order.delivery_method ||
      Number(session.metadata?.shipping_cost_cents) !== order.shipping_cost_cents
    ) {
      return NextResponse.json({ error: "Checkout amount does not match the order." }, { status: 400 });
    }

    if (order.delivery_method !== "conference") {
      const checkoutPostalCode =
        session.collected_information?.shipping_details?.address?.postal_code ??
        session.shipping_details?.address?.postal_code;
      if (
        typeof checkoutPostalCode !== "string" ||
        normalizeCanadianPostalCode(checkoutPostalCode) !==
          normalizeCanadianPostalCode(order.delivery_postal_code || "")
      ) {
        const { error: reviewError } = await admin
          .from("orders")
          .update({ status: "address_review", payment_status: "paid" })
          .eq("id", order.id);
        if (reviewError) {
          return NextResponse.json({ error: reviewError.message }, { status: 500 });
        }
        return NextResponse.json({ received: true });
      }
    }

    const { error: updateError } = await admin
      .from("orders")
      .update({ status: "submitted", payment_status: "paid" })
      .eq("id", order.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    if (promoOrder) {
      const emailStatus = order.promo_confirmation_email_status;
      const updatedAt = order.promo_confirmation_email_updated_at
        ? Date.parse(order.promo_confirmation_email_updated_at)
        : NaN;
      const retryAfter = Date.now() - 10 * 60 * 1000;

      if (emailStatus === "sending" && Number.isFinite(updatedAt) && updatedAt > retryAfter) {
        console.info("Promo confirmation email is already being processed.", {
          eventId: event.id,
          orderId: order.id,
        });
        return NextResponse.json({ received: true });
      }

      if (emailStatus !== "pending" && emailStatus !== "sending" && emailStatus !== "sent") {
        return NextResponse.json(
          { error: "Promo confirmation email status is invalid." },
          { status: 500 }
        );
      }

      if (emailStatus !== "sent") {
        let claimQuery = admin
          .from("orders")
          .update({
            promo_confirmation_email_status: "sending",
            promo_confirmation_email_updated_at: new Date().toISOString(),
          })
          .eq("id", order.id)
          .eq("promo_confirmation_email_status", emailStatus);

        if (emailStatus === "sending") {
          claimQuery = Number.isFinite(updatedAt)
            ? claimQuery.lt(
                "promo_confirmation_email_updated_at",
                new Date(retryAfter).toISOString()
              )
            : claimQuery.is("promo_confirmation_email_updated_at", null);
        }

        const { data: claimedOrder, error: claimError } = await claimQuery
          .select("id")
          .maybeSingle();

        if (claimError) {
          console.error("Promo confirmation email claim failed.", {
            eventId: event.id,
            orderId: order.id,
            error: claimError.message,
          });
          return NextResponse.json({ error: claimError.message }, { status: 500 });
        }

        if (claimedOrder) {
          try {
            let recipient = session.customer_details?.email || session.customer_email;
            if (!recipient) {
              const { data: profile, error: profileError } = await admin
                .from("profiles")
                .select("email")
                .eq("id", order.user_id)
                .maybeSingle();
              if (profileError) throw profileError;
              recipient = profile?.email;
            }
            if (!recipient) throw new Error("The promo order has no customer email address.");

            await sendPromoOrderConfirmationEmail({
              to: recipient,
              orderId: order.id,
              quantity: order.quantity,
            });
          } catch (emailError) {
            const { error: releaseError } = await admin
              .from("orders")
              .update({
                promo_confirmation_email_status: "pending",
                promo_confirmation_email_updated_at: null,
              })
              .eq("id", order.id)
              .eq("promo_confirmation_email_status", "sending");

            console.error("Promo confirmation email failed.", {
              orderId: order.id,
              error:
                emailError instanceof Error ? emailError.message : "Unknown email error.",
              releaseError: releaseError?.message,
            });
            return NextResponse.json(
              { error: "Promo confirmation email could not be sent." },
              { status: 500 }
            );
          }

          const { error: sentError } = await admin
            .from("orders")
            .update({
              promo_confirmation_email_status: "sent",
              promo_confirmation_email_updated_at: new Date().toISOString(),
            })
            .eq("id", order.id)
            .eq("promo_confirmation_email_status", "sending");

          if (sentError) {
            console.error("Promo confirmation email status could not be saved.", {
              orderId: order.id,
              error: sentError.message,
            });
            return NextResponse.json(
              { error: "Promo confirmation email status could not be saved." },
              { status: 500 }
            );
          }
          console.info("Promo confirmation email accepted by SMTP.", {
            eventId: event.id,
            orderId: order.id,
          });
        } else {
          console.info("Promo confirmation email claim was not acquired.", {
            eventId: event.id,
            orderId: order.id,
            emailStatus,
          });
        }
      } else {
        console.info("Promo confirmation email was already sent.", {
          eventId: event.id,
          orderId: order.id,
        });
      }
    }
  } else {
    const { error: updateError } = await admin
      .from("orders")
      .update({ status: "payment_expired", payment_status: "expired" })
      .eq("id", order.id)
      .eq("payment_status", "unpaid");

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
