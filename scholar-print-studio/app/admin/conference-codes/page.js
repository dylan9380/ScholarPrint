import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ConferenceCodeManager from "./promo-manager";

export const metadata = {
  title: "Conference Promo Codes",
  robots: { index: false, follow: false },
};

export default async function ConferenceCodesPage() {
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

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <Link href="/admin/orders" className="text-sm text-cyan underline underline-offset-2">
        Back to order progress
      </Link>
      <p className="mb-3 mt-6 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan">
        Admin / Conference partnerships
      </p>
      <h1 className="mb-2 font-display text-4xl font-semibold tracking-[-0.05em]">
        Conference promo codes
      </h1>
      <p className="mb-8 max-w-2xl text-sm text-ink/60">
        Create private codes for conferences that have confirmed a poster pledge. Each code applies the
        matching per-poster rate to attendee orders. Track active and inactive codes below and deactivate
        or reactivate any organizer code immediately.
      </p>
      <ConferenceCodeManager />
    </div>
  );
}

function AdminError({ message }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="font-display text-2xl font-semibold">Could not manage conference codes</h1>
      <p className="mt-3 text-sm text-proofred" role="alert">{message}</p>
      <Link href="/dashboard" className="mt-5 inline-block text-cyan underline">
        Back to My Orders
      </Link>
    </div>
  );
}
