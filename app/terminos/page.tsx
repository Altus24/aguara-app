import { MarketingShell } from "@/components/landing/marketing-shell";
import TerminosDocumento from "@/components/legal/TerminosDocumento";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Términos, Condiciones y Política de Privacidad",
  description:
    "Términos y Condiciones de Uso y Política de Privacidad (Ley 25.326) de Aguará App y sus identificadores QR.",
  path: "/terminos",
});

export default function TerminosPage() {
  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-6 py-14 sm:py-20">
        <TerminosDocumento />
      </article>
    </MarketingShell>
  );
}
