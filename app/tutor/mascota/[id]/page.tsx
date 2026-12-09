import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Mi mascota",
  robots: NOINDEX_ROBOTS,
};

export const instant = false;

type PageProps = {
  params: Promise<{ id: string }> | { id: string };
};

/** Rutas viejas /tutor/mascota/:id → panel con menú lateral. */
export default async function TutorMascotaPage({ params }: PageProps) {
  const resolved = await Promise.resolve(params);
  const id = encodeURIComponent(resolved.id || "");
  redirect(`/tutor?tab=mascotas&mascota=${id}`);
}
