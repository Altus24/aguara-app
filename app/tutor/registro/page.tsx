import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Registrar tutor",
  robots: { index: false, follow: false },
};

export default function TutorRegistroPage() {
  redirect("/registro?rol=tutor");
}
