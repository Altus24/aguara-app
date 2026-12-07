import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Registrar clínica",
  robots: { index: false, follow: false },
};

export default function ClinicaRegistroPage() {
  redirect("/registro?rol=clinica");
}
