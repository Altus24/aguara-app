"use client";

import type { ReactNode } from "react";

import ConfirmHost from "@/components/ConfirmHost";
import PwaProvider from "@/components/pwa/PwaProvider";
import StandaloneHomeRedirect from "@/components/pwa/StandaloneHomeRedirect";
import { ChapitasAuthProvider } from "@/context/AuthContext";
import { ClinicAuthProvider } from "@/context/ClinicAuthContext";
import { PanelViewProvider } from "@/context/PanelViewContext";
import { TutorAuthProvider } from "@/context/TutorAuthContext";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ChapitasAuthProvider>
      <TutorAuthProvider>
        <ClinicAuthProvider>
          <PanelViewProvider>
            {children}
            <ConfirmHost />
            <StandaloneHomeRedirect />
            <PwaProvider />
          </PanelViewProvider>
        </ClinicAuthProvider>
      </TutorAuthProvider>
    </ChapitasAuthProvider>
  );
}
