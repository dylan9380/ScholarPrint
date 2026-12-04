import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendOrderStatusUpdateEmail } from "@/lib/order-status-email";
import {
  getOrderStatusLabel,
  ORDER_PROGRESS_STATUSES,
} from "@/lib/order-status";

export const runtime = "nodejs";

function errorResponse(message, status) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request, { params }) {
  const supabase = createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) return errorResponse(userError.message, 401);
  if (!user) return errorResponse("Please sign in to manage orders.", 401);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) return errorResponse(profileError.message, 500);
  if (!profile?.is_admin) return errorResponse("Admin access is required.", 403);

  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse("The order update request is invalid.", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("The order update request is invalid.", 400);
  }
  const status = body.status;
  const retryNotification = body.retryNotification === true;
  if (
    typeof status !== "string" ||
    !ORDER_PROGRESS_STATUSES.some((option) => option.value === status)
  ) {
    return errorResponse("Choose a valid order progress status.", 400);
  }
  if (
    body.retryNotification !== undefined &&
    typeof body.retryNotification !== "boolean"
  ) {
    return errorResponse("The email retry request is invalid.", 400);
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, user_id, title, status, payment_status, conference")
    .eq("id", params.orderId)
    .maybeSingle();

  if (orderError) return errorResponse(orderError.message, 500);
  if (!order) return errorResponse("The order was not found.", 404);
  if (order.payment_status !== "paid") {
    return errorResponse("Only paid orders can have progress updates.", 409);
  }

  let statusUpdated = false;
  if (retryNotification) {
    if (order.status !== status) {
      return errorResponse("Refresh the order before retrying its email.", 409);
    }
  } else {
    if (order.status === status) {
      return NextResponse.json({
        status: order.status,
        statusUpdated: false,
        notificationSent: null,
      });
    }

    const { data: updatedOrder, error: updateError } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", order.id)
      .eq("status", order.status)
      .select("id, user_id, title, status")
      .maybeSingle();

    if (updateError) return errorResponse(updateError.message, 500);
    if (!updatedOrder) {
      return errorResponse("This order changed in another session. Refresh and try again.", 409);
    }
    statusUpdated = true;
  }

  let recipient;
  try {
    const admin = createAdminClient();
    const { data: customerProfile, error: customerError } = await admin
      .from("profiles")
      .select("email")
      .eq("id", order.user_id)
      .maybeSingle();

    if (customerError) throw customerError;
    recipient = customerProfile?.email?.trim();

    if (!recipient) {
      const { data: customer, error: authUserError } =
        await admin.auth.admin.getUserById(order.user_id);
      if (authUserError) throw authUserError;
      recipient = customer.user?.email;
    }
    if (!recipient) throw new Error("The customer account has no email address.");

    await sendOrderStatusUpdateEmail({
      to: recipient,
      orderId: order.id,
      orderTitle: order.title || "Poster order",
      statusLabel: getOrderStatusLabel(status, order),
    });
  } catch (notificationError) {
    const message =
      notificationError instanceof Error
        ? notificationError.message
        : "Unknown email notification error.";
    console.error("Order status notification failed.", {
      orderId: order.id,
      status,
      error: message,
    });
    return NextResponse.json({
      status,
      statusUpdated,
      notificationSent: false,
      notificationError: message,
    });
  }

  return NextResponse.json({
    status,
    statusUpdated,
    notificationSent: true,
  });
}
