import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminOrderStatusControl from "./status-control";

export const metadata = {
  title: "Manage Orders",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminOrdersPage() {
  const supabase = createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    return <AdminError message={`Could not verify your account: ${userError.message}`} />;
  }
  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return <AdminError message={`Could not verify admin access: ${profileError.message}`} />;
  }
  if (!profile?.is_admin) redirect("/dashboard");

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("id, title, customer_name, status, payment_status, delivery_method, created_at")
    .eq("payment_status", "paid")
    .order("created_at", { ascending: false });

  if (ordersError) {
    return <AdminError message={`Could not load orders: ${ordersError.message}`} />;
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <Link href="/dashboard" className="text-sm text-cyan underline underline-offset-2">
        Back to My Orders
      </Link>
      <p className="mb-3 mt-6 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan">
        Admin / Order progress
      </p>
      <h1 className="mb-2 font-display text-4xl font-bold tracking-[-0.05em]">
        Manage orders
      </h1>
      <p className="mb-8 text-sm text-ink/60">
        Updating an order status adds it to the customer&apos;s timeline and emails them.
      </p>

      {orders.length === 0 ? (
        <p className="border border-ink/15 bg-white p-5 text-sm text-ink/60">
          There are no paid orders to update.
        </p>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article key={order.id} className="border border-ink/15 bg-white p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">
                Order {order.id}
              </p>
              <h2 className="mt-1 break-words font-display text-xl font-semibold">
                {order.title || "Poster order"}
              </h2>
              <p className="mt-1 text-sm text-ink/60">
                {order.customer_name} ·{" "}
                {order.delivery_method === "shipped" ? "Shipping" : "Pickup / local delivery"}
              </p>
              <p className="mt-1 text-xs text-ink/50">
                Placed{" "}
                {new Date(order.created_at).toLocaleDateString("en-CA", {
                  timeZone: "America/Toronto",
                })}
              </p>
              <AdminOrderStatusControl order={order} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function AdminError({ message }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="font-display text-2xl font-semibold">Could not manage orders</h1>
      <p className="mt-3 text-sm text-proofred" role="alert">{message}</p>
      <Link href="/dashboard" className="mt-5 inline-block text-cyan underline">
        Back to My Orders
      </Link>
    </div>
  );
}
