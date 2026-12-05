import OrderForm from "./order-form";
import LandingHero from "./hero";

export const metadata = {
  title: "Academic & Conference Poster Printing",
  description:
    "Order 36 × 48 in matte academic and conference posters online. Upload a PDF or PPTX, preview your print, and choose local or tracked Canadian delivery.",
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
      "Order 36 × 48 in matte academic and conference posters online. Upload a PDF or PPTX, preview your print, and choose local or tracked Canadian delivery.",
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

      <section className="max-w-4xl mx-auto px-6 py-16 grid md:grid-cols-3 gap-8 text-sm">
        <div>
          <div className="font-mono text-xs text-kraft mb-2">01</div>
          <h3 className="font-display font-semibold mb-1">Upload and preview</h3>
          <p className="text-ink/70">Attach your PDF or PPTX and check its preview before ordering.</p>
        </div>
        <div>
          <div className="font-mono text-xs text-kraft mb-2">02</div>
          <h3 className="font-display font-semibold mb-1">One standard poster</h3>
          <p className="text-ink/70">Standard 3 ft × 4 ft matte paper, sized for academic posters.</p>
        </div>
        <div>
          <div className="font-mono text-xs text-kraft mb-2">03</div>
          <h3 className="font-display font-semibold mb-1">Submit and track</h3>
          <p className="text-ink/70">Get an on-screen confirmation and track your order from your dashboard.</p>
        </div>
      </section>

      <section
        id="order"
        className="scroll-mt-8 border-y border-[#2A2E35]/10 bg-[#FAF9F6]"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20">
          <div className="mb-10 max-w-3xl">
            <p className="mb-3 inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#E04F33]">
              <span
                className="grid grid-cols-2 gap-0.5"
                aria-hidden="true"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#06B6D4]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#EC4899]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#EAB308]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#18181B]" />
              </span>
              Start an order
            </p>
            <h2 className="font-display text-4xl font-semibold leading-tight tracking-[-0.04em] text-[#141619] sm:text-5xl">
              Configure your print.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#141619]/65">
              Set the details, review your proof, and confirm the print specification before checkout.
            </p>
          </div>
          <OrderForm />
        </div>
      </section>
    </div>
  );
}
