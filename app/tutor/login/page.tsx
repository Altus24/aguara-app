import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Ingreso tutores",
  robots: { index: false, follow: false },
};

/** Redirect que lee searchParams: no puede ser navegación instantánea. */
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TutorLoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  qs.set("rol", "tutor");
  const from = first(params.from);
  if (from) qs.set("from", from);
  redirect(`/login?${qs.toString()}`);
}
