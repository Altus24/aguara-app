"use client";

import type { ReactNode } from "react";
import { Suspense } from "react";

import ConfirmHost from "@/components/ConfirmHost";
import FotoPerfilCropHost from "@/components/mascotas/FotoPerfilCropHost";
import ToastHost from "@/components/ToastHost";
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
            <FotoPerfilCropHost />
            <ToastHost />
            <Suspense fallback={null}>
              <StandaloneHomeRedirect />
            </Suspense>
            <PwaProvider />
          </PanelViewProvider>
        </ClinicAuthProvider>
      </TutorAuthProvider>
    </ChapitasAuthProvider>
  );
}
