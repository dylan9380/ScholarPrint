import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { getDeliveryDetails } from "@/lib/delivery";
import { getConferencePromo } from "@/lib/conference-promotions";
import { isValidStripeCheckoutUrl } from "@/lib/stripe/checkout-url";
import { createCheckoutMetadata } from "@/lib/checkout-order";
import { STANDARD_UNIT_PRICE_CENTS } from "@/lib/checkout-pricing";

function errorResponse(message, status) {
  return NextResponse.json({ error: message }, { status });
}

async function removePendingUpload(admin, path) {
  try {
    const { error } = await admin.storage.from("poster-files").remove([path]);
    return error?.message ?? null;
  } catch (cleanupError) {
    return cleanupError instanceof Error
      ? cleanupError.message
      : "Unknown storage cleanup error.";
  }
}

function parseDeliveryPostalCode(formData, pickupOnly) {
  if (pickupOnly) return { postalCode: null };
  const entry = formData.get("deliveryPostalCode");
  if (entry !== null && typeof entry !== "string") {
    return { error: "Enter a valid Canadian postal code." };
  }
  const postalCode = typeof entry === "string" ? entry.trim() : "";
  if (!postalCode || postalCode.length > 20) {
    return { error: "Enter a valid Canadian postal code to estimate delivery." };
  }
  return { postalCode };
}

export async function POST(request) {
  const supabase = createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) return errorResponse(userError.message, 401);
  if (!user) return errorResponse("Please sign in before checkout.", 401);

  let stripe;
  let admin;
  let siteUrl;
  try {
    stripe = getStripe();
    admin = createAdminClient();
    siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL).origin;
  } catch (configurationError) {
    return errorResponse(configurationError.message, 503);
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("The order details could not be read.", 400);
  }

  const quantity = Number(formData.get("quantity"));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return errorResponse("Choose between 1 and 20 copies.", 400);
  }

  const rawPromoCode = String(formData.get("promoCode") ?? "").trim();
  let promo = null;
  if (rawPromoCode) {
    try {
      promo = await getConferencePromo(admin, rawPromoCode);
    } catch (promoError) {
      return errorResponse(
        promoError instanceof Error ? promoError.message : "Could not validate the conference code.",
        503
      );
    }
    if (!promo) return errorResponse("That conference code is not valid or is no longer active.", 400);
  }

  const promoCode = promo?.code ?? null;
  const conference = promo?.conferenceName ?? null;
  const { postalCode: deliveryPostalCode, error: postalCodeError } =
    parseDeliveryPostalCode(formData, promo?.pickupOnly === true);
  if (postalCodeError) return errorResponse(postalCodeError, 400);
  const deliveryDetails = promo?.pickupOnly
    ? { deliveryMethod: "conference", shippingCents: 0 }
    : getDeliveryDetails(deliveryPostalCode);
  if (!deliveryDetails) {
    return errorResponse("Enter a valid Canadian postal code to calculate delivery.", 400);
  }

  const titleEntry = formData.get("title");
  const customerNameEntry = formData.get("customerName");
  const title = typeof titleEntry === "string" ? titleEntry.trim().slice(0, 200) : "";
  const submittedCustomerName =
    typeof customerNameEntry === "string" ? customerNameEntry.trim().slice(0, 120) : "";
  let accountName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim().slice(0, 120)
      : "";
  if (!accountName) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) return errorResponse(profileError.message, 500);
    accountName =
      typeof profile?.full_name === "string" ? profile.full_name.trim().slice(0, 120) : "";
  }
  const customerName = accountName || submittedCustomerName;
  if (!customerName) return errorResponse("Enter the customer name for this order.", 400);
  if (!title) return errorResponse("Enter a poster title for this order.", 400);

  const notes = String(formData.get("notes") ?? "").slice(0, 2000);
  const preflightWarningCount = Number(
    formData.get("preflightWarningCount") ?? "0"
  );
  const preflightAcknowledged =
    formData.get("preflightAcknowledged") === "true";
  if (
    !Number.isInteger(preflightWarningCount) ||
    preflightWarningCount < 0 ||
    preflightWarningCount > 1000
  ) {
    return errorResponse("The print-resolution check is invalid.", 400);
  }
  if (preflightWarningCount > 0 && !preflightAcknowledged) {
    return errorResponse(
      "Review and acknowledge the low-resolution warnings before checkout.",
      400
    );
  }

  const fileEntry = formData.get("file");
  const file =
    fileEntry && typeof fileEntry !== "string" && typeof fileEntry.arrayBuffer === "function"
      ? fileEntry
      : null;

  if (!file || file.size === 0) {
    return errorResponse("Upload the print-ready PDF or PPTX file before checkout.", 400);
  }

  const extensionIndex = file.name.lastIndexOf(".");
  const extension =
    extensionIndex > 0 ? file.name.slice(extensionIndex + 1).toLowerCase() : "";
  if (!["pdf", "pptx"].includes(extension)) {
    return errorResponse("Upload a PDF or PPTX file.", 400);
  }

  const orderId = randomUUID();
  const rawFilename = file.name.slice(0, extensionIndex);
  const safeFilename = `${rawFilename
    .replace(/[\\/?#\x00-\x1f]/g, "_")
    .slice(0, 180) || "poster"}.${extension}`;
  const filePath = `${user.id}/${orderId}/${safeFilename}`;
  const unitPriceCents = promo?.unitPriceCents ?? STANDARD_UNIT_PRICE_CENTS;
  const { error: uploadError } = await admin.storage
    .from("poster-files")
    .upload(filePath, file, { contentType: file.type || undefined });

  if (uploadError) {
    return errorResponse(`Could not upload the poster file: ${uploadError.message}`, 500);
  }

  const metadata = createCheckoutMetadata({
    orderId,
    userId: user.id,
    title,
    customerName,
    quantity,
    promoCode,
    conference,
    deliveryDetails,
    deliveryPostalCode,
    notes,
    preflightWarningCount,
    preflightAcknowledged,
    filePath,
    fileName: safeFilename,
  });

  let session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        allowed_payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "cad",
              product_data: {
                name: "Conference poster",
                description: "Standard 3 ft × 4 ft matte paper poster",
              },
              unit_amount: unitPriceCents,
            },
            quantity,
          },
        ],
        client_reference_id: orderId,
        customer_email: user.email || undefined,
        metadata,
        ...(!promo?.pickupOnly && {
          shipping_address_collection: { allowed_countries: ["CA"] },
          shipping_options: [
            {
              shipping_rate_data: {
                type: "fixed_amount",
                fixed_amount: {
                  amount: deliveryDetails.shippingCents,
                  currency: "cad",
                },
                display_name:
                  deliveryDetails.deliveryMethod === "local"
                    ? "Free Local Delivery (GTA & Kitchener-Waterloo)"
                    : 'Tracked Courier Tube Shipping (38" Protective Tube)',
              },
            },
          ],
        }),
        success_url: `${siteUrl}/order/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/order/cancelled`,
      },
      { idempotencyKey: `conference-poster-${orderId}` }
    );
  } catch (checkoutError) {
    const cleanupError = await removePendingUpload(admin, filePath);
    const cleanupMessage = cleanupError
      ? ` The unsubmitted file could not be removed: ${cleanupError}`
      : "";
    return errorResponse(
      `Could not create secure checkout: ${checkoutError.message}.${cleanupMessage}`,
      502
    );
  }

  if (!isValidStripeCheckoutUrl(session.url)) {
    let cleanupWarning = "";
    try {
      await stripe.checkout.sessions.expire(session.id);
      const cleanupError = await removePendingUpload(admin, filePath);
      if (cleanupError) {
        cleanupWarning = ` The unsubmitted file could not be removed: ${cleanupError}`;
      }
    } catch (expireError) {
      cleanupWarning = ` Stripe checkout could not be expired: ${expireError.message}`;
    }

    const reason = session.url
      ? "Stripe returned an invalid checkout URL."
      : "Stripe did not return a checkout URL.";
    return errorResponse(`${reason}${cleanupWarning}`, 502);
  }

  return NextResponse.json({ url: session.url });
}
