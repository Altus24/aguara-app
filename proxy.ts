import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const CANONICAL_HOST = "aguara-app.com";

/** QRs viejos usaban /tutor/mascota/:id (panel privado) en vez de la ficha pública. */
function rewriteLegacyQrPath(pathname: string): string {
  const match = /^\/tutor\/mascota\/([^/]+)\/?$/.exec(pathname);
  if (!match) return pathname;
  return `/mascota/${match[1]}`;
}

/**
 * QRs impresos con *.vercel.app (p. ej. aguara-app-2a5v.vercel.app)
 * deben aterrizar en el dominio canónico y en la ficha pública.
 */
export function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase() || "";
  if (!host || host === CANONICAL_HOST || host === `www.${CANONICAL_HOST}`) {
    return NextResponse.next();
  }
  if (!host.endsWith(".vercel.app")) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.protocol = "https:";
  url.hostname = CANONICAL_HOST;
  url.port = "";
  url.pathname = rewriteLegacyQrPath(url.pathname);
  return NextResponse.redirect(url, 308);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
