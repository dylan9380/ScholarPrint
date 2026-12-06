"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getDeliveryDetails } from "@/lib/delivery";
import { STANDARD_UNIT_PRICE_CENTS } from "@/lib/checkout-pricing";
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
  const [postalCode, setPostalCode] = useState("");
  const [file, setFile] = useState(null);
  const [preflight, setPreflight] = useState({
    status: "idle",
    warnings: [],
    error: "",
  });
  const [preflightAcknowledged, setPreflightAcknowledged] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoTouched, setPromoTouched] = useState(false);
  const [promoValidation, setPromoValidation] = useState({
    code: "",
    status: "idle",
    details: null,
    error: "",
  });
  const promoValidationRequest = useRef(0);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(null);
  const [accountNameAvailable, setAccountNameAvailable] = useState(false);
  const normalizedPromoCode = promoCode.trim().toUpperCase();
  const promoDetails =
    promoValidation.status === "valid" &&
    promoValidation.code === normalizedPromoCode
      ? promoValidation.details
      : null;
  const promoApplied = Boolean(promoDetails);
  const pickupOnlyPromo = promoDetails?.pickupOnly === true;
  const deliveryDetails = pickupOnlyPromo
    ? {
        isLocal: false,
        deliveryMethod: "conference",
        shippingCents: 0,
        label: `Conference pickup · ${promoDetails.conferenceName}`,
        estimatedWindow: "",
      }
    : getDeliveryDetails(postalCode);
  const isValidQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= 20;
  const priceQuantity = isValidQuantity ? quantity : 0;
  const baseTotalCents = STANDARD_UNIT_PRICE_CENTS * priceQuantity;
  const unitPriceCents = promoDetails?.unitPriceCents ?? STANDARD_UNIT_PRICE_CENTS;
  const itemTotalCents = unitPriceCents * priceQuantity;
  const shippingCents = pickupOnlyPromo ? 0 : deliveryDetails?.shippingCents ?? 0;
  const totalCents = itemTotalCents + shippingCents;
  const preflightWarningCount = preflight.warnings.length;
  const isPreflightPending = Boolean(file) && preflight.status !== "ready";

  useEffect(() => {
    let cancelled = false;

    async function setNameFromAccount(user) {
      if (!user) {
        if (!cancelled) {
          setCustomerName("");
          setAccountNameAvailable(false);
        }
        return;
      }

      let fullName =
        typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name.trim()
          : "";
      if (!fullName) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();
        if (profileError) throw profileError;
        fullName =
          typeof profile?.full_name === "string" ? profile.full_name.trim() : "";
      }

      if (!cancelled) {
        setCustomerName(fullName);
        setAccountNameAvailable(Boolean(fullName));
      }
    }

    supabase.auth.getUser().then(({ data, error: userError }) => {
      if (cancelled) return;
      if (userError && userError.name !== "AuthSessionMissingError") {
        setError(userError.message);
        return;
      }

      const user = data.user;
      setIsSignedIn(Boolean(user));
      return setNameFromAccount(user);
    }).catch((userError) => {
      if (!cancelled) {
        setError(userError instanceof Error ? userError.message : "Could not load your account details.");
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setIsSignedIn(Boolean(user));
      setNameFromAccount(user).catch((userError) => {
        if (!cancelled) {
          setError(userError instanceof Error ? userError.message : "Could not load your account details.");
        }
      });
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  async function validatePromoCode(code) {
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) return null;

    const requestId = promoValidationRequest.current + 1;
    promoValidationRequest.current = requestId;
    setPromoValidation({
      code: normalizedCode,
      status: "checking",
      details: null,
      error: "",
    });

    try {
      const response = await fetch("/api/conference-promos/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalizedCode }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "That conference code is not valid.");
      if (requestId !== promoValidationRequest.current) return null;

      setPromoValidation({
        code: normalizedCode,
        status: "valid",
        details: result.promo,
        error: "",
      });
      setError("");
      return result.promo;
    } catch (validationError) {
      const message = validationError instanceof Error
        ? validationError.message
        : "Could not validate the conference code.";
      if (requestId === promoValidationRequest.current) {
        setPromoValidation({
          code: normalizedCode,
          status: "invalid",
          details: null,
          error: message,
        });
      }
      return null;
    }
  }

  async function startCheckout() {
    if (!isValidQuantity) {
      setError("Choose between 1 and 20 copies.");
      document.getElementById("poster-copies").focus();
      return;
    }

    let promoForCheckout = promoDetails;
    if (promoCode.trim() && !promoForCheckout) {
      promoForCheckout = await validatePromoCode(promoCode);
      if (!promoForCheckout) {
        setError("That conference code is not recognized or is no longer active.");
        document.getElementById("promo-code")?.focus();
        return;
      }
    }

    const pickupOnlyForCheckout = promoForCheckout?.pickupOnly === true;
    const checkoutDeliveryDetails = pickupOnlyForCheckout
      ? { deliveryMethod: "conference", shippingCents: 0 }
      : getDeliveryDetails(postalCode);
    let customerNameForCheckout = customerName.trim();
    if (!customerNameForCheckout) {
      const {
        data: { user },
        error: accountError,
      } = await supabase.auth.getUser();
      if (accountError && accountError.name !== "AuthSessionMissingError") {
        setError(accountError.message);
        return;
      }

      if (user) {
        customerNameForCheckout =
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name.trim()
            : "";
        if (!customerNameForCheckout) {
          const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("full_name")
            .eq("id", user.id)
            .maybeSingle();
          if (profileError) {
            setError(profileError.message);
            return;
          }
          customerNameForCheckout =
            typeof profile?.full_name === "string" ? profile.full_name.trim() : "";
        }
        if (customerNameForCheckout) {
          setCustomerName(customerNameForCheckout);
          setAccountNameAvailable(true);
        }
      }
    }
    const requiredField =
      (!customerNameForCheckout && document.getElementById("customer-name")) ||
      (!title.trim() && document.getElementById("poster-title")) ||
      ((!file || file.size === 0) && document.getElementById("poster-file")) ||
      (!pickupOnlyForCheckout && !postalCode.trim() && document.getElementById("delivery-postal-code"));

    if (requiredField) {
      setError(
        requiredField.id === "customer-name"
          ? "Enter your full name before checkout."
          : requiredField.id === "poster-title"
            ? "Enter a poster title before checkout."
            : requiredField.id === "poster-file"
              ? "Upload the print-ready PDF or PPTX file before checkout."
              : "Enter a postal code to estimate delivery."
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

    if (!pickupOnlyForCheckout && !checkoutDeliveryDetails) {
      setError("Enter a valid Canadian postal code to calculate delivery.");
      document.getElementById("delivery-postal-code").focus();
      return;
    }

    setStatus("saving");

    const formData = new FormData();
    formData.set("customerName", customerNameForCheckout);
    formData.set("title", title.trim());
    formData.set("quantity", String(quantity));
    formData.set("notes", notes);
    formData.set("promoCode", promoForCheckout?.code || "");
    formData.set("preflightWarningCount", String(preflightWarningCount));
    formData.set(
      "preflightAcknowledged",
      String(preflightWarningCount > 0 && preflightAcknowledged)
    );
    if (!pickupOnlyForCheckout) {
      formData.set("deliveryPostalCode", postalCode.trim());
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
      {!(isSignedIn && accountNameAvailable) && (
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
      )}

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

      <div className="rounded-xl border border-[#DDD8CF] border-l-4 border-l-[#FF4D00] bg-white p-4 shadow-sm sm:p-5">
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
              promoValidationRequest.current += 1;
              setPromoValidation({ code: "", status: "idle", details: null, error: "" });
              setError("");
            }}
            onBlur={() => {
              setPromoTouched(true);
              if (promoCode.trim()) validatePromoCode(promoCode);
            }}
            placeholder="Enter discount code"
            autoCapitalize="none"
          />
        </div>
        <p className="mt-2 text-xs text-ink/60" aria-live="polite">
          {promoApplied
            ? `Conference pricing applied: ${formatPrice(promoDetails.unitPriceCents)} per poster for ${promoDetails.conferenceName}${promoDetails.pickupOnly ? " · conference pickup" : ""}.`
            : promoValidation.status === "checking" && promoValidation.code === normalizedPromoCode
              ? "Checking conference code…"
              : promoTouched && normalizedPromoCode
                ? promoValidation.error || "That code isn’t recognized. Check it or remove it to continue."
              : "Have a discount code? Enter it here."}
        </p>
      </div>

      {!promoApplied && (
        <fieldset className="rounded-lg border border-[#E2DDD5] bg-white/50 p-4">
          <legend className="field-label px-1">Delivery estimate</legend>
          <p className="mb-4 text-sm text-ink/60">
            Add your postal code to estimate delivery. Stripe securely collects your full address at checkout.
          </p>
          <div>
            <label htmlFor="delivery-postal-code" className="field-label">Canadian postal code</label>
            <input
              id="delivery-postal-code"
              className="field-input"
              value={postalCode}
              onChange={(event) => {
                setPostalCode(event.target.value);
                setError("");
              }}
              autoComplete="postal-code"
              maxLength={20}
              placeholder="e.g. N2L 3G1"
              required
            />
            <p
              className={`mt-2 rounded-lg border px-3 py-2 text-xs ${
                deliveryDetails?.isLocal
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : deliveryDetails
                    ? "border-cyan/30 bg-cyan/5 text-ink"
                    : "border-[#E2DDD5] bg-[#FAF9F6] text-[#5C615E]"
              }`}
              aria-live="polite"
              role="status"
            >
              {deliveryDetails?.label ||
                "Free delivery in GTA & Kitchener-Waterloo · $20 flat-rate tracked shipping across Canada"}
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
            {postalCode.trim() && !deliveryDetails && (
              <p className="mt-2 text-xs text-proofred" role="alert">
                Enter a valid Canadian postal code to calculate delivery.
              </p>
            )}
          </div>
        </fieldset>
      )}

      <div>
        <label htmlFor="poster-file" className="field-label">Poster file (PDF or PPTX)</label>
        <div
          className={`overflow-hidden rounded-lg border-2 border-dashed shadow-sm transition ${
            file
              ? "border-emerald-600 bg-emerald-50/40"
              : "border-[#DDD8CF] bg-white hover:border-[#FF4D00] hover:bg-orange-50/30"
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
            className="block cursor-pointer p-5 outline-none transition peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-[#FF4D00]"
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
            {pickupOnlyPromo
              ? "Conference pickup · no delivery fee"
              : "Free delivery in GTA & Kitchener-Waterloo · $20 flat-rate tracked shipping across Canada"}
          </p>

          {promoApplied && (
            <div className="mt-4 rounded-lg border border-[#E2DDD5] bg-[#FAF9F6] px-3 py-3">
              <p className="font-mono text-[9px] uppercase tracking-wider text-[#5C615E]">
                Conference pledge rate
              </p>
              <p className="mt-1 text-sm font-medium">
                {promoDetails.conferenceName} · {formatPrice(unitPriceCents)} per poster
              </p>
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
                  className="mt-1 accent-[#FF4D00]"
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
                {formatPrice(unitPriceCents)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[#5C615E]">Delivery / Shipping</span>
              <span className="text-right">
                {pickupOnlyPromo || deliveryDetails?.shippingCents === 0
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
                {isValidQuantity && (pickupOnlyPromo || deliveryDetails)
                  ? formatPrice(totalCents)
                  : "—"}
              </span>
            </div>
            {!pickupOnlyPromo && !deliveryDetails && (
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
