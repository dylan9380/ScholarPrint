import OrderForm from "./order-form";
import LandingHero from "./hero";
import Image from "next/image";
import Link from "next/link";

export const metadata = {
  title: "Academic & Conference Poster Printing",
  description:
    "Order 36 × 48 in matte academic and conference posters online. Ask about pledge-based conference pricing, local or tracked Canadian delivery, and onsite printing.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_CA",
    url: "/",
    siteName: "Scholar Print Studio",
    title: "Academic & Conference Poster Printing",
    description:
      "Order 36 × 48 in matte academic and conference posters online. Ask about pledge-based conference pricing, local or tracked Canadian delivery, and onsite printing.",
  },
};

export default function HomePage() {
  const siteUrl = new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://scholarprint.ca"
  ).origin;
  const organizationSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Scholar Print Studio",
    url: siteUrl,
    logo: new URL("/scholar-print-mark.svg", siteUrl).toString(),
  }).replace(/</g, "\\u003c");
  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: organizationSchema }}
      />
      <LandingHero />

      <section
        id="order"
        className="scroll-mt-8 border-y border-[#E2DDD5] bg-[#FAF9F6]"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20">
          <div className="mb-10 max-w-3xl">
            <p className="mb-3 inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#FF4D00]">
              <Image
                src="/scholar-print-mark.svg"
                alt=""
                width={20}
                height={20}
                aria-hidden="true"
                className="h-5 w-5 object-contain"
              />
              Start an order
            </p>
            <h2 className="font-display text-4xl font-semibold leading-tight tracking-[-0.04em] text-[#1F2421] sm:text-5xl">
              Configure your print.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5C615E]">
              Set the details, review your proof, and confirm the print specification before checkout.
            </p>
          </div>
          <OrderForm />
        </div>
      </section>

      <section
        id="conference-faq"
        className="border-t border-[#E2DDD5] bg-[#FAF9F6]"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20">
          <div className="mb-9 max-w-3xl">
            <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#FF4D00]">
              Conference printing
            </p>
            <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.04em] text-[#1F2421] sm:text-4xl">
              Poster printing for research events.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5C615E]">
              Coordinating a conference or class presentation? Ask about
              pledged-volume rates, student pricing, and onsite printing quotes.
            </p>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link
              href="/faq"
              className="font-display text-sm font-semibold text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 transition hover:text-[#C4452B]"
            >
              Read conference FAQs <span aria-hidden="true">↗</span>
            </Link>
            <Link
              href="/contact"
              className="font-display text-sm font-semibold text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 transition hover:text-[#C4452B]"
            >
              Ask about student pricing or onsite printing <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
