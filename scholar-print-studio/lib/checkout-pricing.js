export const STANDARD_UNIT_PRICE_CENTS = 7999;
export const PROMO_UNIT_PRICE_CENTS = 4000;
export const PROMO_CODE = "UWPsych389";
export const PROMO_CONFERENCE = "Psych389 University of Waterloo";

export const CONFERENCE_PLEDGE_TIERS = [
  { minimumPledge: 10, maximumPledge: 24, unitPriceCents: 6999 },
  { minimumPledge: 25, maximumPledge: 49, unitPriceCents: 5999 },
  { minimumPledge: 50, maximumPledge: 99, unitPriceCents: 4999 },
  { minimumPledge: 100, maximumPledge: null, unitPriceCents: 4000 },
];

export function getConferencePledgeTier(pledgedQuantity) {
  if (!Number.isInteger(pledgedQuantity) || pledgedQuantity < 10) return null;
  return [...CONFERENCE_PLEDGE_TIERS]
    .reverse()
    .find((tier) => pledgedQuantity >= tier.minimumPledge) ?? null;
}

export function isPromoCode(value) {
  return typeof value === "string" && value.trim().toUpperCase() === PROMO_CODE.toUpperCase();
}
