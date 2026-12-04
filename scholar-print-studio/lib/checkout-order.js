import { getDeliveryDetails } from "@/lib/delivery";
import {
  PROMO_CODE,
  PROMO_CONFERENCE,
  PROMO_UNIT_PRICE_CENTS,
  STANDARD_UNIT_PRICE_CENTS,
  isPromoCode,
} from "@/lib/checkout-pricing";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NOTE_CHUNK_SIZE = 400;

export function createCheckoutMetadata({
  orderId,
  userId,
  title,
  customerName,
  quantity,
  promoCode,
  conference,
  deliveryDetails,
  deliveryAddress,
  notes,
  preflightWarningCount = 0,
  preflightAcknowledged = false,
  filePath,
  fileName,
}) {
  const metadata = {
    order_id: orderId,
    user_id: userId,
    title,
    customer_name: customerName,
    quantity: String(quantity),
    promo_code: promoCode || "",
    conference: conference || "",
    delivery_method: deliveryDetails.deliveryMethod,
    shipping_cost_cents: String(deliveryDetails.shippingCents),
    delivery_address_line1: deliveryAddress?.line1 || "",
    delivery_address_line2: deliveryAddress?.line2 || "",
    delivery_city: deliveryAddress?.city || "",
    delivery_region: deliveryAddress?.region || "",
    delivery_postal_code: deliveryAddress?.postalCode || "",
    delivery_country: deliveryAddress?.country || "",
    preflight_warning_count: String(preflightWarningCount),
    preflight_acknowledged: String(preflightAcknowledged),
    file_path: filePath,
    file_name: fileName,
  };
  const characters = Array.from(notes);
  const chunks = [];

  for (let index = 0; index < characters.length; index += NOTE_CHUNK_SIZE) {
    chunks.push(characters.slice(index, index + NOTE_CHUNK_SIZE).join(""));
  }

  metadata.notes_chunk_count = String(chunks.length);
  chunks.forEach((chunk, index) => {
    metadata[`notes_${index}`] = chunk;
  });

  return metadata;
}

export function getPendingUploadFromSession(session) {
  const metadata = session.metadata ?? {};
  const orderId = metadata.order_id;
  const userId = metadata.user_id;
  const filePath = metadata.file_path;
  const fileName = metadata.file_name;

  if (!filePath && !fileName) return null;
  if (
    typeof orderId !== "string" ||
    !UUID_PATTERN.test(orderId) ||
    typeof userId !== "string" ||
    !UUID_PATTERN.test(userId) ||
    session.client_reference_id !== orderId ||
    typeof filePath !== "string" ||
    typeof fileName !== "string" ||
    !fileName ||
    fileName.includes("/") ||
    fileName.includes("\\") ||
    fileName === "." ||
    fileName === ".." ||
    filePath !== `${userId}/${orderId}/${fileName}`
  ) {
    throw new Error("The checkout file reference is invalid.");
  }

  return { path: filePath, name: fileName };
}

function requiredMetadata(metadata, key) {
  const value = metadata[key];
  if (typeof value !== "string" || !value) {
    throw new Error(`The checkout is missing ${key}.`);
  }
  return value;
}

function readNotes(metadata) {
  const count = Number(metadata.notes_chunk_count);
  if (!Number.isInteger(count) || count < 0 || count > 5) {
    throw new Error("The checkout notes are invalid.");
  }

  const chunks = [];
  for (let index = 0; index < count; index += 1) {
    chunks.push(requiredMetadata(metadata, `notes_${index}`));
  }
  return chunks.join("");
}

export async function createPaidOrderFromCheckoutSession(
  admin,
  session,
  expectedUserId
) {
  const metadata = session.metadata ?? {};
  const orderId = requiredMetadata(metadata, "order_id");
  const userId = requiredMetadata(metadata, "user_id");

  if (
    !UUID_PATTERN.test(orderId) ||
    !UUID_PATTERN.test(userId) ||
    session.client_reference_id !== orderId ||
    (expectedUserId && userId !== expectedUserId)
  ) {
    throw new Error("The checkout user or order reference is invalid.");
  }
  if (session.payment_status !== "paid") {
    throw new Error("The checkout payment has not completed.");
  }
  if (session.currency?.toLowerCase() !== "cad") {
    throw new Error("The checkout currency is invalid.");
  }

  const preflightWarningCount = Number(metadata.preflight_warning_count ?? "0");
  const preflightAcknowledgedValue = metadata.preflight_acknowledged ?? "false";
  if (
    !Number.isInteger(preflightWarningCount) ||
    preflightWarningCount < 0 ||
    preflightWarningCount > 1000 ||
    !["true", "false"].includes(preflightAcknowledgedValue)
  ) {
    throw new Error("The checkout print-resolution confirmation is invalid.");
  }
  const preflightAcknowledged = preflightAcknowledgedValue === "true";
  if (preflightWarningCount > 0 && !preflightAcknowledged) {
    throw new Error("The low-resolution warnings were not acknowledged.");
  }

  const title = requiredMetadata(metadata, "title");
  const customerName = requiredMetadata(metadata, "customer_name");
  const quantity = Number(requiredMetadata(metadata, "quantity"));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    throw new Error("The checkout quantity is invalid.");
  }

  const promoCodeValue = metadata.promo_code || "";
  const promoCode = promoCodeValue
    ? isPromoCode(promoCodeValue)
      ? PROMO_CODE
      : null
    : null;
  if (promoCodeValue && !promoCode) {
    throw new Error("The checkout promotion is invalid.");
  }

  const conference = promoCode ? PROMO_CONFERENCE : null;
  if ((metadata.conference || "") !== (conference || "")) {
    throw new Error("The checkout conference does not match the order.");
  }

  const deliveryAddress = {
    line1: metadata.delivery_address_line1 || null,
    line2: metadata.delivery_address_line2 || null,
    city: metadata.delivery_city || null,
    region: metadata.delivery_region || null,
    postalCode: metadata.delivery_postal_code || null,
    country: metadata.delivery_country || null,
  };
  const deliveryDetails = promoCode
    ? { deliveryMethod: "conference", shippingCents: 0 }
    : getDeliveryDetails(deliveryAddress.postalCode || "");

  if (!deliveryDetails) {
    throw new Error("The checkout delivery postal code is invalid.");
  }
  if (!promoCode) {
    if (
      !deliveryAddress.line1 ||
      !deliveryAddress.city ||
      !deliveryAddress.region ||
      !deliveryAddress.country ||
      deliveryAddress.country.toUpperCase() !== "CANADA"
    ) {
      throw new Error("The checkout delivery address is incomplete.");
    }
  }

  const metadataShippingCents = Number(metadata.shipping_cost_cents);
  if (
    metadata.delivery_method !== deliveryDetails.deliveryMethod ||
    metadataShippingCents !== deliveryDetails.shippingCents ||
    (session.shipping_cost?.amount_total ?? 0) !== deliveryDetails.shippingCents
  ) {
    throw new Error("The checkout delivery amount does not match the order.");
  }

  const unitPriceCents = promoCode
    ? PROMO_UNIT_PRICE_CENTS
    : STANDARD_UNIT_PRICE_CENTS;
  const priceCents = unitPriceCents * quantity;
  if (session.amount_total !== priceCents + deliveryDetails.shippingCents) {
    throw new Error("The checkout amount does not match the order.");
  }

  const upload = getPendingUploadFromSession(session);
  if (!upload) {
    throw new Error("The checkout file reference is missing.");
  }

  const checkoutAddress =
    session.collected_information?.shipping_details?.address ??
    session.shipping_details?.address;
  const checkoutPostalCode = checkoutAddress?.postal_code;
  const addressNeedsReview =
    !promoCode &&
    (typeof checkoutPostalCode !== "string" ||
      checkoutPostalCode.toUpperCase().replace(/\s/g, "") !==
        deliveryAddress.postalCode.toUpperCase().replace(/\s/g, ""));

  const order = {
    id: orderId,
    user_id: userId,
    title,
    width_in: 36,
    height_in: 48,
    material: "matte",
    quantity,
    customer_name: customerName,
    rush: false,
    status: addressNeedsReview ? "address_review" : "submitted",
    payment_status: "paid",
    promo_code: promoCode,
    conference,
    delivery_method: deliveryDetails.deliveryMethod,
    shipping_cost_cents: deliveryDetails.shippingCents,
    delivery_address_line1: deliveryAddress.line1,
    delivery_address_line2: deliveryAddress.line2,
    delivery_city: deliveryAddress.city,
    delivery_region: deliveryAddress.region,
    delivery_postal_code: deliveryAddress.postalCode,
    delivery_country: deliveryAddress.country,
    price_cents: priceCents,
    stripe_checkout_session_id: session.id,
    notes: readNotes(metadata),
    preflight_warning_count: preflightWarningCount,
    preflight_acknowledged: preflightAcknowledged,
  };

  const { data, error } = await admin.rpc("create_paid_order_from_checkout", {
    p_order: order,
    p_file_path: upload.path,
    p_file_name: upload.name,
  });
  if (error) throw new Error(`Could not save the paid order: ${error.message}`);

  const savedOrder = Array.isArray(data) ? data[0] : data;
  if (!savedOrder) {
    throw new Error("The paid order was not returned by the database.");
  }
  return savedOrder;
}
