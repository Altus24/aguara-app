import type { ReactNode } from "react";

import { LandingFooter } from "@/components/landing/footer";
import { LandingHeader } from "@/components/landing/header";
import { WhatsAppFloat } from "@/components/landing/whatsapp-float";

export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <LandingHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter />
      <WhatsAppFloat />
    </div>
  );
}
