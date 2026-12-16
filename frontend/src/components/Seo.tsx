import Head from "next/head";

const SITE = "Digimart";
const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://digimart.ng";

type SeoProps = {
  title: string;
  description?: string;
  path?: string;
  image?: string | null;
  product?: any;
  noIndex?: boolean;
};

// Per-page SEO head: unique title, meta description, canonical URL and
// Open Graph tags. Pass `product` on product pages to emit schema.org
// Product JSON-LD so prices and stock can appear in Google results.
export default function Seo({ title, description, path, image, product, noIndex }: SeoProps) {
  const fullTitle = (title ?? "").includes(SITE) ? title : `${title ?? SITE} | ${SITE}`;
  const canonical = `${BASE}${path ?? ""}`;
  const desc = (description ?? "Enterprise IT hardware for Nigerian businesses — networking, security, servers and more, with nationwide delivery.").slice(0, 300);
  const ogImage = image ?? `${BASE}/digimart-logo.png`;

  const productLd = product?.name ? {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku ?? undefined,
    mpn: product.manufacturerPartNumber ?? undefined,
    description: (product.description ?? product.name ?? "").slice(0, 500),
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    image: product.imageUrl ? [product.imageUrl] : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "NGN",
      price: String(Number(product.salePrice ?? product.price ?? 0)),
      availability:
        (product.stock ?? 0) > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: canonical,
    },
  } : null;

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      <link rel="canonical" href={canonical} />
      {noIndex && <meta name="robots" content="noindex" />}
      <meta property="og:type" content={product ? "product" : "website"} />
      <meta property="og:site_name" content={SITE} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={ogImage} />
      <meta name="twitter:card" content="summary_large_image" />
      {productLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productLd) }}
        />
      )}
    </Head>
  );
}
