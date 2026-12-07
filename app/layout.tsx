import type { Metadata, Viewport } from "next";
import { Geist, Inter } from "next/font/google";

import { Providers } from "@/app/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

/** Tipografía oficial del QR impreso (ficha técnica). */
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Aguará App — Identificación inteligente para tu mascota",
    template: "%s · Aguará App",
  },
  description:
    "QR en el collar, perfil del tutor y ficha médica digital. Registrá mascota y tutor en segundos.",
  applicationName: "Aguará",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Aguará",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#f37021",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${inter.variable} h-full scroll-smooth antialiased`}
    >
      <body className="flex min-h-full flex-col bg-aguara-paper font-sans text-aguara-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
