import {
  PROMO_CODE,
  PROMO_CONFERENCE,
  PROMO_UNIT_PRICE_CENTS,
} from "@/lib/checkout-pricing";

export async function getConferencePromo(admin, value, { includeInactive = false } = {}) {
  if (typeof value !== "string" || !value.trim()) return null;
  const code = value.trim().toUpperCase();

  if (code === PROMO_CODE.toUpperCase()) {
    if (!includeInactive) return null;
    return {
      code: PROMO_CODE,
      conferenceName: PROMO_CONFERENCE,
      pledgedQuantity: null,
      unitPriceCents: PROMO_UNIT_PRICE_CENTS,
      pickupOnly: true,
      active: false,
    };
  }

  let query = admin
    .from("conference_promotions")
    .select("id, code, conference_name, pledged_quantity, unit_price_cents, active")
    .eq("code", code);
  if (!includeInactive) query = query.eq("active", true);

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw new Error(`Could not validate the conference code: ${error.message}`);
  }
  if (!data) return null;

  return {
    id: data.id,
    code: data.code,
    conferenceName: data.conference_name,
    pledgedQuantity: data.pledged_quantity,
    unitPriceCents: data.unit_price_cents,
    pickupOnly: false,
    active: data.active,
  };
}
