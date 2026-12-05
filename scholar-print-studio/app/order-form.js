"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getDeliveryDetails } from "@/lib/delivery";
import {
  PROMO_CONFERENCE,
  PROMO_UNIT_PRICE_CENTS,
  STANDARD_UNIT_PRICE_CENTS,
  isPromoCode,
} from "@/lib/checkout-pricing";
import { formatCAD } from "@/lib/format-currency";
import { isValidStripeCheckoutUrl } from "@/lib/stripe/checkout-url";
import AuthModal from "./auth-modal";
import PrintProofPreview from "./print-proof-preview";

function formatPrice(cents) {
  return formatCAD(cents);
}

export default function OrderForm() {
  const supabase = createClient();
  const [customerName, setCustomerName] = useState("");
  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState({
    line1: "",
    line2: "",
    city: "",
    region: "",
    postalCode: "",
    country: "Canada",
  });
  const [file, setFile] = useState(null);
  const [preflight, setPreflight] = useState({
    status: "idle",
    warnings: [],
    error: "",
  });
  const [preflightAcknowledged, setPreflightAcknowledged] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoTouched, setPromoTouched] = useState(false);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(null);
  const promoApplied = isPromoCode(promoCode);
  const isCanadianAddress = deliveryAddress.country.trim().toUpperCase() === "CANADA";
  const deliveryDetails =
    !promoApplied && isCanadianAddress
      ? getDeliveryDetails(deliveryAddress.postalCode)
      : null;
  const isValidQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= 20;
  const priceQuantity = isValidQuantity ? quantity : 0;
  const baseTotalCents = STANDARD_UNIT_PRICE_CENTS * priceQuantity;
  const itemTotalCents =
    (promoApplied ? PROMO_UNIT_PRICE_CENTS : STANDARD_UNIT_PRICE_CENTS) * priceQuantity;
  const shippingCents = promoApplied ? 0 : deliveryDetails?.shippingCents ?? 0;
  const totalCents = itemTotalCents + shippingCents;
  const preflightWarningCount = preflight.warnings.length;
  const isPreflightPending = Boolean(file) && preflight.status !== "ready";

  useEffect(() => {
    let cancelled = false;

    supabase.auth.getUser().then(({ data, error: userError }) => {
      if (cancelled) return;
      if (userError && userError.name !== "AuthSessionMissingError") {
        setError(userError.message);
        return;
      }

      const user = data.user;
      setIsSignedIn(Boolean(user));
      const fullName = user?.user_metadata?.full_name;
      if (typeof fullName === "string" && fullName.trim()) {
        setCustomerName((currentName) => currentName || fullName.trim());
      }
    }).catch((userError) => {
      if (!cancelled) {
        setError(userError instanceof Error ? userError.message : "Could not load your account details.");
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setIsSignedIn(Boolean(user));
      const fullName = user?.user_metadata?.full_name;
      if (typeof fullName === "string" && fullName.trim()) {
        setCustomerName((currentName) => currentName || fullName.trim());
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  async function startCheckout() {
    if (!isValidQuantity) {
      setError("Choose between 1 and 20 copies.");
      document.getElementById("poster-copies").focus();
      return;
    }

    const requiredAddressFields = [
      { id: "delivery-address-line1", value: deliveryAddress.line1 },
      { id: "delivery-address-city", value: deliveryAddress.city },
      { id: "delivery-address-region", value: deliveryAddress.region },
      { id: "delivery-address-postal-code", value: deliveryAddress.postalCode },
      { id: "delivery-address-country", value: deliveryAddress.country },
    ];
    const missingAddressField = !promoApplied
      ? requiredAddressFields.find((field) => !field.value.trim())
      : null;
    const requiredField =
      (!customerName.trim() && document.getElementById("customer-name")) ||
      (!title.trim() && document.getElementById("poster-title")) ||
      ((!file || file.size === 0) && document.getElementById("poster-file")) ||
      (missingAddressField && document.getElementById(missingAddressField.id));

    if (requiredField) {
      setError(
        requiredField.id === "customer-name"
          ? "Enter your full name before checkout."
          : requiredField.id === "poster-title"
            ? "Enter a poster title before checkout."
            : requiredField.id === "poster-file"
              ? "Upload the print-ready PDF or PPTX file before checkout."
              : "Complete the delivery address before checkout."
      );
      requiredField.focus();
      return;
    }

    if (preflight.status !== "ready") {
      setError(
        preflight.error
          ? "Resolution checking failed. Choose another PDF or PPTX before continuing."
          : "Wait for the resolution check to finish before continuing."
      );
      return;
    }

    if (preflightWarningCount > 0 && !preflightAcknowledged) {
      setError("Review and acknowledge the low-resolution warnings before continuing.");
      document.getElementById("preflight-acknowledgment")?.focus();
      return;
    }

    if (!promoApplied && !isCanadianAddress) {
      setError("Delivery is currently available to Canadian addresses only.");
      document.getElementById("delivery-address-country").focus();
      return;
    }

    if (!promoApplied && !deliveryDetails) {
      setError("Enter a valid Canadian postal code to calculate delivery.");
      document.getElementById("delivery-address-postal-code").focus();
      return;
    }

    setStatus("saving");

    const formData = new FormData();
    formData.set("customerName", customerName.trim());
    formData.set("title", title.trim());
    formData.set("quantity", String(quantity));
    formData.set("notes", notes);
    formData.set("promoCode", promoCode.trim());
    formData.set("preflightWarningCount", String(preflightWarningCount));
    formData.set(
      "preflightAcknowledged",
      String(preflightWarningCount > 0 && preflightAcknowledged)
    );
    if (!promoApplied) {
      formData.set("deliveryAddressLine1", deliveryAddress.line1.trim());
      formData.set("deliveryAddressLine2", deliveryAddress.line2.trim());
      formData.set("deliveryCity", deliveryAddress.city.trim());
      formData.set("deliveryRegion", deliveryAddress.region.trim());
      formData.set("deliveryPostalCode", deliveryAddress.postalCode.trim());
      formData.set("deliveryCountry", deliveryAddress.country.trim());
    }
    if (file) formData.set("file", file);

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();

      if (response.status === 401) {
        setStatus("idle");
        setAuthOpen(true);
        return;
      }

      if (!response.ok) {
        setError(result.error || "Could not start checkout.");
        setStatus("idle");
        return;
      }

      if (!isValidStripeCheckoutUrl(result.url)) {
        setError(
          result.url
            ? "The payment link is invalid. Please try again or contact support."
            : "Checkout did not return a payment link. Please try again."
        );
        setStatus("idle");
        return;
      }

      window.location.assign(new URL(result.url).href);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not start checkout.");
      setStatus("idle");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (status !== "idle") return;
    setStatus("checking-auth");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError && userError.name !== "AuthSessionMissingError") {
        setError(userError.message);
        setStatus("idle");
        return;
      }

      if (!user) {
        setStatus("idle");
        setAuthOpen(true);
        return;
      }

      setStatus("idle");
      await startCheckout();
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not check your sign-in status.");
      setStatus("idle");
    }
  }

  function handleFileSelection(nextFile) {
    setFile(nextFile);
    setPreflight({
      status: nextFile ? "loading" : "idle",
      warnings: [],
      error: "",
    });
    setPreflightAcknowledged(false);
    setError("");
  }

  return (
    <>
    {isSignedIn === false && (
      <p className="mb-6 text-sm text-ink/60">
        Sign in or create an account to submit an order.
      </p>
    )}
    {isSignedIn && (
      <p className="mb-6 text-sm text-ink/60">
        Signed in as <span className="font-semibold text-ink">{customerName || "you"}</span>.
      </p>
    )}
    <form
      onSubmit={handleSubmit}
      className="order-form grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
      noValidate
    >
      <div className="space-y-7 lg:col-span-7">
      <div>
        <label htmlFor="customer-name" className="field-label">Your full name</label>
        <input
          id="customer-name"
          className="field-input"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          maxLength={120}
          autoComplete="name"
          required
        />
      </div>

      <div>
        <label htmlFor="poster-title" className="field-label">Poster title</label>
        <input
          id="poster-title"
          className="field-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. CPA 2026 — Attention and Memory"
          maxLength={200}
          required
        />
      </div>

      <div className="rounded-xl border border-[#DDD8CF] border-l-4 border-l-[#D95338] bg-white p-4 shadow-sm sm:p-5">
        <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5C615E]">
          Press specification
        </p>
        <div className="flex flex-wrap gap-2">
          {['36" × 48"', "600 DPI", "Matte Stock"].map((specification) => (
            <span
              key={specification}
              className="border border-[#E2DDD5] bg-[#FAF9F6] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wide text-[#1F2421]"
            >
              {specification}
            </span>
          ))}
        </div>
        <p className="mt-3 font-display text-sm font-semibold text-[#1F2421]">
          Full-colour printing on matte paper.
        </p>
      </div>

      <div>
        <label htmlFor="poster-copies" className="field-label">Copies</label>
        <input
          id="poster-copies"
          type="number"
          min={1}
          max={20}
          step={1}
          className="field-input max-w-32"
          value={quantity}
          onChange={(e) => setQuantity(Number(e.target.value))}
          aria-invalid={!isValidQuantity}
          required
        />
        {!isValidQuantity && (
          <p className="mt-2 text-sm text-proofred" role="alert">
            Choose between 1 and 20 copies.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-[#E2DDD5] bg-white p-4 shadow-sm">
        <label htmlFor="promo-code" className="field-label">Discount code</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="promo-code"
            className="field-input"
            value={promoCode}
            onChange={(e) => {
              setPromoCode(e.target.value);
              setPromoTouched(false);
            }}
            onBlur={() => setPromoTouched(true)}
            placeholder="Enter discount code"
            autoCapitalize="none"
          />
        </div>
        <p className="text-xs text-ink/60 mt-2">
          {promoApplied
            ? `Discount applied. Delivery is fixed to ${PROMO_CONFERENCE}; no address or delivery fee is needed.`
            : promoTouched && promoCode.trim()
              ? "That code isn’t recognized. Check it or remove it to continue."
              : "Have a discount code? Enter it here."}
        </p>
      </div>

      {!promoApplied && (
        <fieldset className="rounded-lg border border-[#E2DDD5] bg-white/50 p-4">
          <legend className="field-label px-1">Delivery address</legend>
          <p className="mb-4 text-sm text-ink/60">
            Delivery pricing is based on your Canadian postal code.
          </p>
          <div className="space-y-4">
            <div>
              <label htmlFor="delivery-address-line1" className="field-label">Street address</label>
              <input
                id="delivery-address-line1"
                className="field-input"
                value={deliveryAddress.line1}
                onChange={(event) => setDeliveryAddress({ ...deliveryAddress, line1: event.target.value })}
                autoComplete="address-line1"
                maxLength={200}
                required
              />
            </div>
            <div>
              <label htmlFor="delivery-address-line2" className="field-label">
                Apartment, unit, or suite <span className="normal-case tracking-normal">(optional)</span>
              </label>
              <input
                id="delivery-address-line2"
                className="field-input"
                value={deliveryAddress.line2}
                onChange={(event) => setDeliveryAddress({ ...deliveryAddress, line2: event.target.value })}
                autoComplete="address-line2"
                maxLength={100}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="delivery-address-city" className="field-label">City</label>
                <input
                  id="delivery-address-city"
                  className="field-input"
                  value={deliveryAddress.city}
                  onChange={(event) => setDeliveryAddress({ ...deliveryAddress, city: event.target.value })}
                  autoComplete="address-level2"
                  maxLength={100}
                  required
                />
              </div>
              <div>
                <label htmlFor="delivery-address-region" className="field-label">Province / state</label>
                <input
                  id="delivery-address-region"
                  className="field-input"
                  value={deliveryAddress.region}
                  onChange={(event) => setDeliveryAddress({ ...deliveryAddress, region: event.target.value })}
                  autoComplete="address-level1"
                  maxLength={100}
                  required
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="delivery-address-postal-code" className="field-label">Postal / ZIP code</label>
                <input
                  id="delivery-address-postal-code"
                  className="field-input"
                  value={deliveryAddress.postalCode}
                  onChange={(event) => setDeliveryAddress({ ...deliveryAddress, postalCode: event.target.value })}
                  autoComplete="postal-code"
                  maxLength={20}
                  required
                />
                <p
                  className={`mt-2 border px-3 py-2 text-xs ${
                    deliveryDetails?.isLocal
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : deliveryDetails
                        ? "border-cyan/30 bg-cyan/5 text-ink"
                        : "border-[#E2DDD5] bg-[#FAF9F6] text-[#5C615E]"
                  }`}
                  aria-live="polite"
                  role="status"
                >
                  {deliveryDetails
                    ? deliveryDetails.label
                    : "Free delivery in GTA & Kitchener-Waterloo · $20 flat-rate tracked shipping across Canada"}
                </p>
                {deliveryDetails && (
                  <p className="mt-1 text-[11px] text-ink/50">
                    {deliveryDetails.estimatedWindow}
                  </p>
                )}
                {deliveryDetails && (
                  <p className="mt-1 text-[11px] text-ink/50">
                    Use this same postal code in Stripe checkout so the delivery rate stays accurate.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="delivery-address-country" className="field-label">Country</label>
                <input
                  id="delivery-address-country"
                  className="field-input"
                  value={deliveryAddress.country}
                  onChange={(event) => setDeliveryAddress({ ...deliveryAddress, country: event.target.value })}
                  autoComplete="country-name"
                  maxLength={100}
                  required
                />
              </div>
            </div>
          </div>
        </fieldset>
      )}

      <div>
        <label htmlFor="poster-file" className="field-label">Poster file (PDF or PPTX)</label>
        <div
          className={`overflow-hidden rounded-lg border-2 border-dashed shadow-sm transition ${
            file
              ? "border-emerald-600 bg-emerald-50/40"
              : "border-[#DDD8CF] bg-white hover:border-[#D95338] hover:bg-orange-50/30"
          }`}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            handleFileSelection(event.dataTransfer.files?.[0] ?? null);
          }}
        >
          <input
            id="poster-file"
            type="file"
            accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            className="peer sr-only"
            aria-describedby="poster-file-hint"
            required
            onChange={(event) =>
              handleFileSelection(event.target.files?.[0] ?? null)
            }
          />
          <label
            htmlFor="poster-file"
            className="block cursor-pointer p-5 outline-none transition peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-[#D95338]"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-base font-semibold text-[#1F2421]">
                  {file ? "File attached" : "Drop your print-ready file"}
                </p>
                <p id="poster-file-hint" className="mt-1 text-xs text-[#5C615E]">
                  {file ? file.name : "Drop a file here or choose one from your device."}
                </p>
              </div>
              <div className="flex gap-2" aria-label="Accepted file formats">
                <span className="border border-[#DDD8CF] bg-[#FAF9F6] px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#1F2421]">
                  PDF
                </span>
                <span className="border border-[#DDD8CF] bg-[#FAF9F6] px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#1F2421]">
                  PPTX
                </span>
              </div>
            </div>
            {file && (
              <p className="mt-3 break-all border-t border-emerald-700/15 pt-3 font-mono text-xs font-medium text-emerald-900">
                {file.name}
              </p>
            )}
          </label>
        </div>
        {file && (
          <div className="mt-4 overflow-hidden rounded-lg border border-[#E2DDD5] shadow-sm">
            <div className="bg-paper/70 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink/65">
              Interactive print proof
            </div>
            <div className="p-3 sm:p-4">
              <PrintProofPreview
                file={file}
                onPreflightChange={(result) => {
                  setPreflight(result);
                  if (result.status === "ready") setPreflightAcknowledged(false);
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div>
        <label htmlFor="order-notes" className="field-label">Notes</label>
        <textarea
          id="order-notes"
          className="field-input min-h-[90px]"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Deadline, preferred delivery details, colour matching, or other print notes."
        />
      </div>
      </div>

      <aside className="self-start lg:sticky lg:top-8 lg:col-span-5">
        <div className="rounded-xl border border-[#E2DDD5] bg-[#F2EFE9] p-5 text-[#1F2421] shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-4 border-b border-[#E2DDD5] pb-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5C615E]">
              Order summary
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#5C615E]">
              {priceQuantity} {priceQuantity === 1 ? "copy" : "copies"}
            </p>
          </div>

          <div className="py-5">
            <h3 className="font-display text-xl font-semibold tracking-tight">
              36&quot; × 48&quot; · Full colour
            </h3>
            <p className="mt-1 text-sm text-[#5C615E]">Matte stock</p>
          </div>

          <p className="rounded-lg border border-[#C5D8CE] bg-[#E6EFEA] px-3 py-2.5 text-xs leading-relaxed text-[#234736]">
            Free delivery in GTA &amp; Kitchener-Waterloo · $20 flat-rate tracked shipping across Canada
          </p>

          {promoApplied && (
            <div className="mt-4 rounded-lg border border-[#E2DDD5] bg-[#FAF9F6] px-3 py-3">
              <p className="font-mono text-[9px] uppercase tracking-wider text-[#5C615E]">
                Delivery destination
              </p>
              <p className="mt-1 text-sm font-medium">{PROMO_CONFERENCE}</p>
            </div>
          )}

          {file && preflight.status === "loading" && (
            <p className="mt-4 text-xs text-[#5C615E]" role="status">
              Checking embedded image resolution…
            </p>
          )}
          {preflight.status === "error" && (
            <p className="mt-4 text-sm text-[#B42318]" role="alert">
              Resolution preflight could not complete: {preflight.error} Choose another PDF or PPTX to continue.
            </p>
          )}
          {preflightWarningCount > 0 && (
            <div className="mt-4 rounded-lg border border-amber-400 bg-amber-50 p-4 text-amber-950" role="group">
              <p className="font-semibold">
                Print-resolution warning: {preflightWarningCount} low-resolution{" "}
                {preflightWarningCount === 1 ? "image" : "images"} detected.
              </p>
              <p className="mt-1 text-sm">
                Review the highlighted areas on your proof. These elements may look soft or pixelated when printed.
              </p>
              <label className="mt-3 flex items-start gap-2 text-sm font-medium">
                <input
                  id="preflight-acknowledgment"
                  type="checkbox"
                  className="mt-1 accent-[#D95338]"
                  checked={preflightAcknowledged}
                  onChange={(event) => {
                    setPreflightAcknowledged(event.target.checked);
                    setError("");
                  }}
                />
                <span>
                  I have reviewed the low-resolution warnings on my proof and approve printing as-is
                </span>
              </label>
            </div>
          )}

          <div className="mt-5 space-y-3 border-y border-[#E2DDD5] py-4 font-mono text-xs tabular-nums" aria-live="polite">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[#5C615E]">Price per poster</span>
              <span className="text-right">
                {promoApplied && (
                  <del className="mr-2 text-[#5C615E]">
                    {formatPrice(STANDARD_UNIT_PRICE_CENTS)}
                  </del>
                )}
                {formatPrice(promoApplied ? PROMO_UNIT_PRICE_CENTS : STANDARD_UNIT_PRICE_CENTS)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[#5C615E]">Delivery / Shipping</span>
              <span className="text-right">
                {promoApplied || deliveryDetails?.shippingCents === 0
                  ? "Free"
                  : deliveryDetails
                    ? formatPrice(deliveryDetails.shippingCents)
                    : "Enter postal code"}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-[#E2DDD5] pt-3">
              <span className="text-[#1F2421]">
                Order total <span className="text-[10px] text-[#5C615E]">× {priceQuantity}</span>
              </span>
              <span className="text-right font-semibold">
                {promoApplied && isValidQuantity && (
                  <del className="mr-2 text-xs font-normal text-[#5C615E]">
                    {formatPrice(baseTotalCents)}
                  </del>
                )}
                {isValidQuantity && (promoApplied || deliveryDetails)
                  ? formatPrice(totalCents)
                  : "—"}
              </span>
            </div>
            {!promoApplied && !deliveryDetails && (
              <p className="pt-1 text-right font-sans text-[11px] leading-relaxed text-[#5C615E]">
                Enter a valid Canadian postal code to calculate delivery and the final total.
              </p>
            )}
          </div>

          {error && (
            <p className="mt-4 text-sm text-[#B42318]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={
              status === "checking-auth" ||
              status === "saving" ||
              isPreflightPending ||
              (preflightWarningCount > 0 && !preflightAcknowledged)
            }
            className="order-payment-button mt-5 w-full justify-center"
          >
            {status === "checking-auth"
              ? "Checking sign-in…"
              : status === "saving"
                ? "Preparing secure checkout…"
                : "Continue to payment"}
          </button>
          <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-wider text-[#5C615E]">
            Secure payment via Stripe
          </p>
        </div>
      </aside>
    </form>
      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onSignedIn={() => {
            setAuthOpen(false);
            startCheckout();
          }}
        />
      )}
    </>
  );
}
