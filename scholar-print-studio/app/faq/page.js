import Link from "next/link";
import { conferenceFaqs } from "@/lib/conference-faq";

export const metadata = {
  title: "Academic & Conference Poster Printing FAQs",
  description:
    "Find answers about academic poster printing, conference pledge pricing, private event codes, student pricing for class conferences, delivery, and onsite printing quotes.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    type: "website",
    url: "/faq",
    title: "Academic & Conference Poster Printing FAQs",
    description:
      "Answers about conference pledge rates, student pricing, poster delivery, and onsite printing quotes.",
  },
};

export default function FaqPage() {
  const faqSchema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: conferenceFaqs.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: {
        "@type": "Answer",
        text: answer,
      },
    })),
  }).replace(/</g, "\\u003c");

  return (
    <div className="min-h-[65vh] bg-[#FAF9F6]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: faqSchema }}
      />
      <div className="mx-auto max-w-4xl px-6 py-14 sm:py-20">
        <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#D95338]">
          Help / Academic and conference printing
        </p>
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-[-0.05em] text-[#1F2421] sm:text-5xl">
          Poster printing FAQs
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5C615E]">
          Information for researchers, conference organizers, and students
          preparing posters for class presentations.
        </p>

        <div className="mt-10 divide-y divide-[#E2DDD5] border-y border-[#E2DDD5]">
          {conferenceFaqs.map(({ question, answer }) => (
            <details key={question} className="group py-5">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-5 font-display text-lg font-semibold text-[#1F2421] marker:hidden">
                <span>{question}</span>
                <span
                  className="font-mono text-sm text-[#D95338]"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#5C615E]">
                {answer}
              </p>
            </details>
          ))}
        </div>

        <div className="mt-9 flex flex-wrap gap-5 text-sm font-semibold">
          <Link
            href="/order"
            className="text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 hover:text-[#C4452B]"
          >
            Start an order <span aria-hidden="true">↗</span>
          </Link>
          <Link
            href="/contact"
            className="text-[#D95338] underline decoration-[#D95338]/40 underline-offset-4 hover:text-[#C4452B]"
          >
            Contact us <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
