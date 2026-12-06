import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getConferencePromo } from "@/lib/conference-promotions";

export const runtime = "nodejs";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid conference code." }, { status: 400 });
  }

  const code = body && typeof body === "object" ? body.code : null;
  if (typeof code !== "string" || code.trim().length < 3 || code.trim().length > 80) {
    return NextResponse.json({ error: "Enter a valid conference code." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const promo = await getConferencePromo(admin, code);
    if (!promo) {
      return NextResponse.json({ error: "That code is not recognized or is no longer active." }, { status: 404 });
    }

    return NextResponse.json({
      promo: {
        code: promo.code,
        conferenceName: promo.conferenceName,
        pledgedQuantity: promo.pledgedQuantity,
        unitPriceCents: promo.unitPriceCents,
        pickupOnly: promo.pickupOnly,
      },
    });
  } catch (validationError) {
    const message = validationError instanceof Error
      ? validationError.message
      : "Could not validate the conference code.";
    console.error("Conference promotion validation failed.", { error: message });
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
