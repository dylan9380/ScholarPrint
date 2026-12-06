const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://scholarprint.ca";

export default function sitemap() {
  const lastModified = new Date();
  return [
    {
      url: new URL("/", siteUrl).toString(),
      lastModified,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: new URL("/order", siteUrl).toString(),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: new URL("/faq", siteUrl).toString(),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: new URL("/contact", siteUrl).toString(),
      lastModified,
      changeFrequency: "yearly",
      priority: 0.5,
    },
  ];
}
