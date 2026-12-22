import type { Metadata } from "next";
import Script from "next/script";
import { Archivo, Source_Serif_4 } from "next/font/google";
import { JsonLd } from "@/components/JsonLd";
import { siteDefaultImageUrl, siteGraphJsonLd } from "@/lib/json-ld";
import { publicTitleSegments } from "@/lib/page-meta";
import { getSite, siteOrigin, siteWordmark } from "@/lib/sites";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
  weight: ["400", "500", "600", "700", "800", "900"],
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export function generateMetadata(): Metadata {
  const site = getSite();
  const mark = siteWordmark();
  const origin = siteOrigin();
  const homeTitle = publicTitleSegments().home;
  const ogImage = siteDefaultImageUrl();
  return {
    metadataBase: new URL(origin),
    title: {
      default: homeTitle,
      template: `%s · ${mark}`,
    },
    description: site.description,
    alternates: {
      canonical: "/",
    },
    openGraph: {
      title: homeTitle,
      description: site.description,
      url: origin,
      siteName: mark,
      type: "website",
      images: [{ url: ogImage }],
    },
    twitter: {
      card: "summary_large_image",
      title: homeTitle,
      description: site.description,
      images: [ogImage],
    },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        {
          url: "/favicon-48x48.png",
          sizes: "48x48",
          type: "image/png",
        },
        {
          url: "/favicon-192x192.png",
          sizes: "192x192",
          type: "image/png",
        },
      ],
      apple: [
        {
          url: "/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    other: {
      "color-scheme": "light only",
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" style={{ colorScheme: "only light" }}>
      <head>
        <meta name="color-scheme" content="light only" />
      </head>
      <body className={`${archivo.variable} ${sourceSerif.variable} antialiased`}>
        <JsonLd data={siteGraphJsonLd()} />
        {children}
        {getSite().gaId ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${getSite().gaId}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-gtag" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${getSite().gaId}');`}
            </Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
