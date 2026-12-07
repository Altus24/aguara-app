import Link from "next/link";

import { MarketingShell } from "@/components/landing/marketing-shell";
import { getAllPosts } from "@/lib/blog/posts";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Blog: consejos y guías para mascotas con QR",
  description:
    "Guías prácticas sobre identificadores QR, chapitas digitales y qué hacer si se pierde tu perro o gato.",
  path: "/blog",
  keywords: ["blog mascotas", "identificador QR", "mascota perdida"],
});

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00`));
}

export default function BlogIndexPage() {
  const posts = getAllPosts();

  return (
    <MarketingShell>
      <section className="border-b border-stone-200/80 bg-[radial-gradient(circle_at_top,rgba(243,112,33,0.12),transparent_42%)]">
        <div className="mx-auto max-w-3xl px-6 py-14 sm:py-20">
          <p className="text-sm font-medium text-aguara-orange">Blog Aguará</p>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight text-aguara-ink sm:text-5xl">
            Guías para cuidar y recuperar a tu mascota
          </h1>
          <p className="mt-5 text-pretty text-lg leading-8 text-stone-600">
            Artículos claros sobre identificadores QR, collares inteligentes y reencuentros más
            rápidos.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-14 sm:py-16">
        <ul className="space-y-5">
          {posts.map((post) => (
            <li key={post.slug}>
              <article className="rounded-2xl border border-stone-200/80 bg-white p-6 transition hover:border-aguara-orange/40">
                <p className="text-xs font-medium uppercase tracking-wide text-stone-400">
                  {formatDate(post.datePublished)}
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-aguara-ink">
                  <Link href={`/blog/${post.slug}`} className="hover:text-aguara-orange">
                    {post.title}
                  </Link>
                </h2>
                <p className="mt-2 text-sm leading-6 text-stone-600">{post.description}</p>
                <Link
                  href={`/blog/${post.slug}`}
                  className="mt-4 inline-flex text-sm font-medium text-aguara-orange hover:text-aguara-orange-deep"
                >
                  Leer artículo
                </Link>
              </article>
            </li>
          ))}
        </ul>
      </section>
    </MarketingShell>
  );
}
