import type { Metadata } from "next";

/** Dominio canónico público (SEO / OG / sitemap). */
const PRODUCTION_SITE_URL = "https://aguara-app.com";

function resolveSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    PRODUCTION_SITE_URL;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const normalized = withProto.replace(/\/$/, "");
  // Preferir el dominio custom sobre *.vercel.app para canónicos e indexación.
  if (
    process.env.NODE_ENV === "production" &&
    /\.vercel\.app$/i.test(normalized.replace(/^https?:\/\//i, ""))
  ) {
    return PRODUCTION_SITE_URL;
  }
  return normalized || PRODUCTION_SITE_URL;
}

export const SITE_URL = resolveSiteUrl();

export const SITE_NAME = "Aguará App";

export const DEFAULT_TITLE =
  "Aguará App — Identificador QR para mascotas | Collar con perfil digital";

export const DEFAULT_DESCRIPTION =
  "Identificador QR para el collar de tu perro o gato. Quien lo encuentre te contacta al toque. Perfil del tutor, ficha médica digital y compra online en Argentina. Sin cuotas mensuales.";

export const DEFAULT_OG_IMAGE = "/landing/max-golden.jpg";

export const NOINDEX_ROBOTS = {
  index: false,
  follow: false,
  googleBot: {
    index: false,
    follow: false,
  },
} as const;

type BuildPageMetadataInput = {
  title: string;
  description: string;
  path?: string;
  image?: string;
  noIndex?: boolean;
  keywords?: string[];
  /** Evita el template `%s · Aguará App` (p. ej. home). */
  absoluteTitle?: boolean;
};

export function absoluteUrl(path = "/"): string {
  if (!path || path === "/") return SITE_URL;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function buildPageMetadata({
  title,
  description,
  path = "/",
  image = DEFAULT_OG_IMAGE,
  noIndex = false,
  keywords,
  absoluteTitle = false,
}: BuildPageMetadataInput): Metadata {
  const url = absoluteUrl(path);
  const ogImage = image.startsWith("http") ? image : absoluteUrl(image);

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    keywords,
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: "website",
      locale: "es_AR",
      url,
      siteName: SITE_NAME,
      title,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
    ...(noIndex ? { robots: NOINDEX_ROBOTS } : {}),
  };
}

export function jsonLdScript(data: Record<string, unknown> | Record<string, unknown>[]) {
  return {
    __html: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/logo.png"),
    description: DEFAULT_DESCRIPTION,
    areaServed: {
      "@type": "Country",
      name: "Argentina",
    },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
    inLanguage: "es-AR",
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  };
}

export function productJsonLd(priceArs: number) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Identificador QR Pasador Aguará",
    description:
      "Pasador de collar con QR para mascotas. Activás el perfil digital al escanearlo. Envío a domicilio o retiro en comercios adheridos en Mendoza, Argentina.",
    image: absoluteUrl(DEFAULT_OG_IMAGE),
    brand: {
      "@type": "Brand",
      name: "Aguará",
    },
    offers: {
      "@type": "Offer",
      url: absoluteUrl("/comprar"),
      priceCurrency: "ARS",
      price: String(priceArs),
      availability: "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: SITE_NAME,
      },
    },
  };
}

export function faqPageJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function articleJsonLd(input: {
  title: string;
  description: string;
  path: string;
  datePublished: string;
  dateModified?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.title,
    description: input.description,
    datePublished: input.datePublished,
    dateModified: input.dateModified || input.datePublished,
    author: {
      "@type": "Organization",
      name: SITE_NAME,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/logo.png"),
      },
    },
    mainEntityOfPage: absoluteUrl(input.path),
    image: absoluteUrl(DEFAULT_OG_IMAGE),
  };
}
