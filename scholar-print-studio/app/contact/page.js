import Link from "next/link";

export const metadata = {
  title: "Contact Scholar Print Studio",
  description:
    "Contact Scholar Print Studio about academic poster orders, conference pledge pricing, student pricing for class conferences, or onsite event printing quotes.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    type: "website",
    url: "/contact",
    title: "Contact Scholar Print Studio",
    description:
      "Ask about poster orders, conference pledge pricing, student pricing for class conferences, or onsite printing quotes.",
  },
};

export default function ContactPage() {
  return (
    <div className="min-h-[65vh] bg-[#FAF9F6]">
      <div className="mx-auto max-w-4xl px-6 py-14 sm:py-20">
        <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#D95338]">
          Get in touch
        </p>
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-[-0.05em] text-[#1F2421] sm:text-5xl">
          Let&apos;s plan your print.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5C615E]">
          Contact us about an academic poster order, a conference partnership,
          student pricing for a class conference, or onsite event printing.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          <section className="rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-sm">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C615E]">
              Poster orders
            </p>
            <h2 className="mt-2 font-display text-xl font-semibold text-[#1F2421]">
              Need help with an order?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5C615E]">
              Include your order number and poster title so we can help you
              faster.
            </p>
            <a
              href="mailto:support@scholarprint.ca?subject=Poster%20order%20help"
              className="mt-5 inline-flex font-display text-sm font-semibold text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 hover:text-[#C4452B]"
            >
              Email support@scholarprint.ca <span className="ml-1" aria-hidden="true">↗</span>
            </a>
          </section>

          <section className="rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-sm">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C615E]">
              Conferences and classes
            </p>
            <h2 className="mt-2 font-display text-xl font-semibold text-[#1F2421]">
              Planning an event?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5C615E]">
              Ask about pledge-based conference rates, student pricing for
              class conferences, or an onsite printing quote. Include the event
              date, venue, expected poster count, and any onsite requirements.
            </p>
            <a
              href="mailto:support@scholarprint.ca?subject=Conference%20and%20class%20poster%20printing"
              className="mt-5 inline-flex font-display text-sm font-semibold text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 hover:text-[#C4452B]"
            >
              Request event pricing <span className="ml-1" aria-hidden="true">↗</span>
            </a>
          </section>
        </div>

        <Link
          href="/faq"
          className="mt-8 inline-flex font-display text-sm font-semibold text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 hover:text-[#C4452B]"
        >
          Browse poster printing FAQs <span className="ml-1" aria-hidden="true">↗</span>
        </Link>
      </div>
    </div>
  );
}
