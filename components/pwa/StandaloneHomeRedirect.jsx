"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

function isStandaloneApp() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean(window.navigator.standalone)
  );
}

/** En la app instalada (PWA), la entrada es login — no la landing. */
export default function StandaloneHomeRedirect() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isStandaloneApp()) return;
    if (pathname !== "/") return;
    router.replace("/login");
  }, [pathname, router]);

  return null;
}
