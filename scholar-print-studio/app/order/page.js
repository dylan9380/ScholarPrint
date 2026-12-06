import OrderForm from "../order-form";

export const metadata = {
  title: "Order an Academic or Conference Poster",
  description:
    "Order a full-colour 36 × 48 inch academic or conference poster online. Upload a PDF or PPTX, review the proof, and choose free local delivery or tracked Canadian shipping.",
  alternates: {
    canonical: "/order",
  },
  openGraph: {
    type: "website",
    url: "/order",
    title: "Order an Academic or Conference Poster",
    description:
      "Order a full-colour 36 × 48 inch academic or conference poster online with local delivery or tracked Canadian shipping.",
  },
};

export default function OrderPage() {
  return (
    <div className="min-h-[65vh] bg-[#FAF9F6]">
      <div className="mx-auto max-w-6xl px-6 py-14 sm:py-20">
        <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#D95338]">
          Academic and conference poster printing
        </p>
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-[-0.05em] text-[#1F2421] sm:text-5xl">
          Order your poster.
        </h1>
        <p className="mb-9 mt-4 max-w-2xl text-base leading-relaxed text-[#5C615E]">
          Configure a full-colour 36&quot; × 48&quot; matte poster, upload your
          print-ready PDF or PPTX, and review the proof before secure checkout.
        </p>
        <OrderForm />
      </div>
    </div>
  );
}
