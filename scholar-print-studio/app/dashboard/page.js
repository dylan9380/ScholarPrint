import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatDeliveryAddress } from "@/lib/delivery-address";
import { formatCAD } from "@/lib/format-currency";
import { isPromoCode } from "@/lib/checkout-pricing";
import { getOrderStatusLabel } from "@/lib/order-status";
import CancellationRequestButton from "../cancellation-request-button";

export const metadata = {
  title: "My Orders",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const rawName = user.user_metadata?.full_name;
  const displayName =
    typeof rawName === "string" && rawName.trim()
      ? rawName.trim()
      : user.email?.split("@")[0] ?? "there";

  const [
    { data: orders, error },
    { data: profile, error: profileError },
    { data: cancellationRequests, error: cancellationError },
  ] = await Promise.all([
    supabase
    .from("orders")
    .select("id, customer_name, title, width_in, height_in, material, quantity, rush, price_cents, payment_status, status, promo_code, conference, delivery_method, shipping_cost_cents, tracking_number, delivery_address_line1, delivery_address_line2, delivery_city, delivery_region, delivery_postal_code, delivery_country, notes, created_at, order_files(id, filename, storage_path, uploaded_at), order_status_updates(id, status, created_at)")
    .eq("user_id", user.id)
    .eq("payment_status", "paid")
    .order("created_at", { ascending: false }),
    supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    supabase
      .from("order_cancellation_requests")
      .select("order_id, status")
      .eq("user_id", user.id),
  ]);
  const ordersWithFiles = await Promise.all(
    (orders ?? []).map(async (order) => ({
      ...order,
      uploadedFiles: await Promise.all(
        (order.order_files ?? []).map(async (file) => {
          const { data, error: fileLinkError } = await supabase.storage
            .from("poster-files")
            .createSignedUrl(file.storage_path, 60 * 60, {
              download: file.filename,
            });
          return {
            id: file.id,
            filename: file.filename,
            signedUrl: data?.signedUrl ?? null,
            error: fileLinkError?.message ?? null,
          };
        })
      ),
    }))
  );
  const isAdmin = profile?.is_admin === true;

  let adminRequests = [];
  let adminRequestError = null;
  let adminOrderTitles = {};
  if (isAdmin) {
    const { data, error: requestError } = await supabase
      .from("order_cancellation_requests")
      .select("id, order_id, user_id, message, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    adminRequestError = requestError;
    adminRequests = data ?? [];

    if (adminRequests.length > 0) {
      const { data: requestOrders, error: requestOrdersError } = await supabase
        .from("orders")
        .select("id, title, customer_name")
        .in("id", adminRequests.map((request) => request.order_id));

      if (requestOrdersError) {
        adminRequestError = requestOrdersError;
      } else {
        adminOrderTitles = Object.fromEntries(
          (requestOrders ?? []).map((order) => [
            order.id,
            { title: order.title, customerName: order.customer_name },
          ])
        );
      }
    }
  }
  const pendingOrderIds = new Set(
    (cancellationRequests ?? [])
      .filter((request) => request.status === "pending")
      .map((request) => request.order_id)
  );

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan">
        Customer portal / Welcome back, {displayName}
      </p>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-ink/15 pb-5">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-[-0.05em] sm:text-5xl">My orders</h1>
          <p className="mt-2 text-sm text-ink/60">Order history and print status.</p>
        </div>
        <Link href="/order" className="btn-primary">
          New order <span aria-hidden="true">↗</span>
        </Link>
      </div>

      {error && <p className="text-proofred text-sm mb-6">{error.message}</p>}
      {profileError && <p className="text-proofred text-sm mb-6">{profileError.message}</p>}
      {cancellationError && (
        <p className="text-proofred text-sm mb-6">{cancellationError.message}</p>
      )}

      {isAdmin && (
        <section className="mb-10 border border-ink/15 bg-white p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-ink/15 pb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-cyan">Staff inbox</p>
              <h2 className="mt-1 font-display text-2xl font-semibold">Cancellation requests</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/orders" className="btn-primary">
                Update order progress
              </Link>
              <Link href="/admin/conference-codes" className="btn-secondary">
                Conference codes
              </Link>
            </div>
          </div>
          {adminRequestError ? (
            <p className="text-sm text-proofred" role="alert">{adminRequestError.message}</p>
          ) : adminRequests.length === 0 ? (
            <p className="text-sm text-ink/60">No pending cancellation requests.</p>
          ) : (
            <ul className="divide-y divide-ink/10">
              {adminRequests.map((request) => (
                <li key={request.id} className="py-4">
                  <p className="font-semibold">
                    {adminOrderTitles[request.order_id]?.title ?? "Poster order"}
                  </p>
                  <p className="mt-1 text-xs text-ink/60">
                    Customer: {adminOrderTitles[request.order_id]?.customerName || "—"}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-ink/80">{request.message}</p>
                  <p className="mt-2 font-mono text-[10px] text-ink/50">
                    Order {request.order_id} · Account {request.user_id} ·{" "}
                    {new Date(request.created_at).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-ink/60">
            Requests do not cancel orders automatically. Contact the customer, then decide whether to cancel.
          </p>
        </section>
      )}

      {!error && (!orders || orders.length === 0) && (
        <section className="grid border border-ink/15 bg-white md:grid-cols-[0.9fr_1.1fr]">
          <div className="flex min-h-64 items-center justify-center border-b border-ink/15 bg-[#F7F6F2] p-8 md:border-b-0 md:border-r">
            <svg
              viewBox="0 0 360 260"
              role="img"
              aria-label="An unprinted poster sheet beneath a printer carriage"
              className="w-full max-w-sm"
            >
              <path d="M56 48H304V224H56z" fill="#fff" stroke="#121212" strokeWidth="2" />
              <path d="M44 40H316V54H44z" fill="#121212" />
              <path d="M162 35H198V59H162z" fill="#FF4D00" />
              <path d="M84 88H220M84 101H184" stroke="#121212" strokeOpacity=".2" strokeWidth="4" />
              <path d="M84 194V126H276" fill="none" stroke="#121212" strokeOpacity=".18" strokeWidth="2" />
              <path d="M84 182C112 168 126 146 152 156S188 173 208 143 242 139 276 116" fill="none" stroke="#FF4D00" strokeWidth="5" />
              <circle cx="208" cy="143" r="5" fill="#121212" />
              <circle cx="276" cy="116" r="6" fill="#FF4D00" />
              <path d="M84 212H276" stroke="#121212" strokeOpacity=".15" strokeWidth="2" strokeDasharray="4 5" />
            </svg>
          </div>
          <div className="flex flex-col items-start justify-center p-7 sm:p-10">
            <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan">
              Your print queue is clear
            </p>
            <h2 className="max-w-md font-display text-3xl font-bold leading-tight tracking-[-0.045em] sm:text-4xl">
              Your next big idea starts here.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-ink/65">
              Place your first order and it will appear here with its payment and print status.
            </p>
            <Link href="/order" className="btn-primary mt-6">
              Start your first poster <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      )}

      {ordersWithFiles.length > 0 && (
        <div className="space-y-4">
          {ordersWithFiles.map((order) => {
            const isPromoOrder = isPromoCode(order.promo_code);
            const destination = isPromoOrder
              ? "PAS Lounge, 3rd Floor, University of Waterloo campus"
              : order.conference || formatDeliveryAddress(order) || "—";
            const statusUpdates = [...(order.order_status_updates ?? [])].sort(
              (first, second) =>
                new Date(first.created_at).getTime() -
                new Date(second.created_at).getTime()
            );

            return (
              <article key={order.id} className="border border-ink/15 bg-white p-4 sm:p-6">
                <header className="flex flex-col gap-3 border-b border-ink/10 pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">
                      Order <span className="break-all">{order.id}</span>
                    </p>
                    <h2 className="mt-1 break-words font-display text-xl font-semibold">
                      {order.title || "Poster order"}
                      {order.rush && (
                        <span className="ml-2 align-middle font-mono text-[11px] text-proofred">
                          RUSH
                        </span>
                      )}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex border border-ink/15 bg-paper/60 px-2 py-1 text-xs font-medium">
                      {getOrderStatusLabel(order.status, order)}
                    </span>
                    <span className="inline-flex border border-ink/15 px-2 py-1 text-xs text-ink/70">
                      {order.payment_status === "paid" ? "Paid" : order.payment_status}
                    </span>
                  </div>
                </header>

                <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  <OrderDetail label="Customer">{order.customer_name || "—"}</OrderDetail>
                  <OrderDetail label="Size and quantity">
                    {order.width_in} × {order.height_in} in · {order.quantity}{" "}
                    {order.quantity === 1 ? "copy" : "copies"}
                  </OrderDetail>
                  <OrderDetail label="Material">
                    <span className="capitalize">{order.material || "—"}</span>
                  </OrderDetail>
                  {isPromoOrder && (
                    <OrderDetail label="Print finish">Full colour</OrderDetail>
                  )}
                  <OrderDetail label="Delivery destination">{destination}</OrderDetail>
                  <OrderDetail label="Delivery method">
                    {isPromoOrder
                      ? "Conference pickup"
                      : order.delivery_method === "shipped"
                        ? "Shipped"
                        : order.conference
                          ? "Conference delivery"
                          : "Local delivery"}
                    {order.tracking_number && (
                      <span className="mt-1 block text-ink/60">
                        Tracking: {order.tracking_number}
                      </span>
                    )}
                    {isPromoOrder && (
                      <span className="mt-1 block text-ink/60">
                        Pickup time: Sunday, December 6th, 2026, 4:00 p.m. to 8:00 p.m.
                      </span>
                    )}
                  </OrderDetail>
                  <OrderDetail label="Promotion">{order.promo_code || "—"}</OrderDetail>
                  <OrderDetail label="Shipping">
                    {formatCAD(order.shipping_cost_cents ?? 0)}
                  </OrderDetail>
                  <OrderDetail label="Total">
                    <span className="font-semibold text-ink">
                      {order.price_cents != null
                        ? formatCAD(order.price_cents + (order.shipping_cost_cents ?? 0))
                        : "—"}
                    </span>
                  </OrderDetail>
                  <OrderDetail label="Placed">
                    {new Date(order.created_at).toLocaleDateString()}
                  </OrderDetail>
                  {order.notes?.trim() && (
                    <OrderDetail label="Order notes">
                      <span className="whitespace-pre-wrap">{order.notes}</span>
                    </OrderDetail>
                  )}
                </dl>

                <section className="mt-5 border-t border-ink/10 pt-4">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink/55">
                    Progress updates
                  </h3>
                  {statusUpdates.length === 0 ? (
                    <p className="mt-2 text-sm text-ink/60">No progress updates yet.</p>
                  ) : (
                    <ol className="mt-2 space-y-2">
                      {statusUpdates.map((update) => (
                        <li
                          key={update.id}
                          className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm"
                        >
                          <span className="font-medium text-ink/80">
                            {getOrderStatusLabel(update.status, order)}
                          </span>
                          <time
                            dateTime={update.created_at}
                            className="text-ink/50"
                          >
                            {new Date(update.created_at).toLocaleString("en-CA", {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone: "America/Toronto",
                            })}
                          </time>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section className="mt-5 border-t border-ink/10 pt-4">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink/55">
                    Uploaded files
                  </h3>
                  {order.uploadedFiles.length === 0 ? (
                    <p className="mt-2 text-sm text-ink/60">No uploaded file is attached to this order.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {order.uploadedFiles.map((file) => (
                        <li key={file.id} className="text-sm">
                          {file.signedUrl ? (
                            <a
                              href={file.signedUrl}
                              className="break-all text-cyan underline underline-offset-2"
                            >
                              Download uploaded file: {file.filename}
                            </a>
                          ) : (
                            <p className="break-words text-proofred" role="alert">
                              Could not create a secure link for {file.filename}: {file.error}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {!["cancelled", "completed"].includes(order.status) && (
                  <div className="mt-5 border-t border-ink/10 pt-4">
                    <CancellationRequestButton
                      orderId={order.id}
                      pending={pendingOrderIds.has(order.id)}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function OrderDetail({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[10px] uppercase tracking-wider text-ink/50">{label}</dt>
      <dd className="mt-1 break-words text-sm text-ink/80">{children}</dd>
    </div>
  );
}
