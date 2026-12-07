import Link from "next/link";

import { Logo } from "@/components/logo";

export function LandingFooter() {
  return (
    <footer className="border-t border-stone-200 bg-aguara-mist">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-6 text-stone-500">
            Identificador QR para mascotas. Collar con perfil del tutor y ficha médica en un solo
            enlace.
          </p>
        </div>
        <div>
          <p className="text-sm font-medium text-aguara-ink">Producto</p>
          <ul className="mt-4 space-y-2 text-sm text-stone-600">
            <li>
              <Link href="/#como-funciona" className="hover:text-aguara-ink">
                Cómo funciona
              </Link>
            </li>
            <li>
              <Link href="/#beneficios" className="hover:text-aguara-ink">
                Beneficios
              </Link>
            </li>
            <li>
              <Link href="/#clinicas" className="hover:text-aguara-ink">
                Para clínicas
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-aguara-ink">
                Preguntas frecuentes
              </Link>
            </li>
            <li>
              <Link href="/blog" className="hover:text-aguara-ink">
                Blog
              </Link>
            </li>
            <li>
              <Link href="/comprar" className="hover:text-aguara-ink">
                Comprar identificador
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-medium text-aguara-ink">Acceso</p>
          <ul className="mt-4 space-y-2 text-sm text-stone-600">
            <li>
              <Link href="/login" className="hover:text-aguara-ink">
                Ingresar
              </Link>
            </li>
            <li>
              <Link href="/registro?rol=tutor" className="hover:text-aguara-ink">
                Registrar tutor
              </Link>
            </li>
            <li>
              <Link href="/registro?rol=clinica" className="hover:text-aguara-ink">
                Registrar clínica
              </Link>
            </li>
          </ul>
          <p className="mt-6 text-sm text-stone-500">
            ¿Tenés una veterinaria?{" "}
            <Link
              href="/login?rol=clinica"
              className="font-medium text-aguara-orange hover:text-aguara-orange-deep"
            >
              Ingresá acá
            </Link>
          </p>
        </div>
      </div>
      <div className="border-t border-stone-200/80">
        <p className="mx-auto max-w-6xl px-6 py-6 text-sm text-stone-500">© 2026 Aguará App</p>
      </div>
    </footer>
  );
}
