import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getConferencePledgeTier } from "@/lib/checkout-pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const PROMO_COLUMNS =
  "id, code, conference_name, pledged_quantity, unit_price_cents, active, created_at";

async function authorizeAdmin() {
  const supabase = createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    return { response: NextResponse.json({ error: userError.message }, { status: 401 }) };
  }
  if (!user) {
    return { response: NextResponse.json({ error: "Please sign in to manage conference codes." }, { status: 401 }) };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return { response: NextResponse.json({ error: profileError.message }, { status: 500 }) };
  }
  if (!profile?.is_admin) {
    return { response: NextResponse.json({ error: "Admin access is required." }, { status: 403 }) };
  }

  return { user };
}

export async function GET() {
  const authorization = await authorizeAdmin();
  if (authorization.response) return authorization.response;

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("conference_promotions")
      .select(PROMO_COLUMNS)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return NextResponse.json({ promotions: data });
  } catch (loadError) {
    const message = loadError instanceof Error ? loadError.message : "Could not load conference codes.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function POST(request) {
  const authorization = await authorizeAdmin();
  if (authorization.response) return authorization.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The conference code request is invalid." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "The conference code request is invalid." }, { status: 400 });
  }

  const conferenceName =
    typeof body.conferenceName === "string" ? body.conferenceName.trim() : "";
  const pledgedQuantity = Number(body.pledgedQuantity);
  const tier = getConferencePledgeTier(pledgedQuantity);
  if (conferenceName.length < 2 || conferenceName.length > 120 || !tier) {
    return NextResponse.json(
      { error: "Enter a conference name and a pledge of at least 10 posters." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const code = `SP-${randomBytes(8).toString("hex").toUpperCase()}`;
    const { data, error } = await admin
      .from("conference_promotions")
      .insert({
        code,
        conference_name: conferenceName,
        pledged_quantity: pledgedQuantity,
        unit_price_cents: tier.unitPriceCents,
        created_by: authorization.user.id,
      })
      .select(PROMO_COLUMNS)
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "A duplicate code was generated. Please try again." }, { status: 409 });
      }
      throw error;
    }

    return NextResponse.json({ promotion: data }, { status: 201 });
  } catch (createError) {
    const message = createError instanceof Error ? createError.message : "Could not create the conference code.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function PATCH(request) {
  const authorization = await authorizeAdmin();
  if (authorization.response) return authorization.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The conference code update is invalid." }, { status: 400 });
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.id !== "string" ||
    typeof body.active !== "boolean"
  ) {
    return NextResponse.json({ error: "The conference code update is invalid." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("conference_promotions")
      .update({ active: body.active })
      .eq("id", body.id)
      .select(PROMO_COLUMNS)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "The conference code was not found." }, { status: 404 });
    }
    return NextResponse.json({ promotion: data });
  } catch (updateError) {
    const message = updateError instanceof Error ? updateError.message : "Could not update the conference code.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
