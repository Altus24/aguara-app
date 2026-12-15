import { Audiences } from "@/components/landing/audiences";
import { Benefits } from "@/components/landing/benefits";
import { FinalCta } from "@/components/landing/final-cta";
import { LandingFooter } from "@/components/landing/footer";
import { LandingHeader } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Trust } from "@/components/landing/trust";
import { WhatsAppFloat } from "@/components/landing/whatsapp-float";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  buildPageMetadata,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  organizationJsonLd,
  websiteJsonLd,
} from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  path: "/",
  absoluteTitle: true,
  keywords: [
    "identificador QR mascota",
    "collar QR perro",
    "placa QR gato",
    "chapita con QR",
    "mascota perdida contacto",
    "ficha médica digital mascota",
  ],
});

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
      <LandingHeader />
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Benefits />
        <Audiences />
        {/* <Trust /> */}
        {/* <FinalCta /> */}
      </main>
      <LandingFooter />
      <WhatsAppFloat />
    </div>
  );
}
