import Link from "next/link";
import { notFound } from "next/navigation";

import { MarketingShell } from "@/components/landing/marketing-shell";
import { JsonLd } from "@/components/seo/JsonLd";
import { getAllPosts, getPostBySlug, getPostSlugs } from "@/lib/blog/posts";
import { articleJsonLd, buildPageMetadata } from "@/lib/seo";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return getPostSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};

  return buildPageMetadata({
    title: post.title,
    description: post.description,
    path: `/blog/${post.slug}`,
    keywords: post.tags,
  });
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${iso}T12:00:00`));
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const related = getAllPosts()
    .filter((item) => item.slug !== post.slug)
    .slice(0, 2);

  return (
    <MarketingShell>
      <JsonLd
        data={articleJsonLd({
          title: post.title,
          description: post.description,
          path: `/blog/${post.slug}`,
          datePublished: post.datePublished,
          dateModified: post.dateModified,
        })}
      />
      <article className="mx-auto max-w-3xl px-6 py-14 sm:py-20">
        <p className="text-sm font-medium text-aguara-orange">
          <Link href="/blog" className="hover:text-aguara-orange-deep">
            Blog
          </Link>
        </p>
        <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight text-aguara-ink sm:text-5xl">
          {post.title}
        </h1>
        <p className="mt-4 text-sm text-stone-500">{formatDate(post.datePublished)}</p>
        <p className="mt-6 text-pretty text-lg leading-8 text-stone-600">{post.description}</p>

        <div className="mt-10 space-y-5 text-base leading-8 text-stone-700">
          {post.content.map((paragraph) => (
            <p key={paragraph.slice(0, 32)}>{paragraph}</p>
          ))}
        </div>

        <div className="mt-12 rounded-2xl border border-stone-200 bg-aguara-mist p-6">
          <h2 className="text-xl font-semibold text-aguara-ink">Probá Aguará</h2>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Comprá el Identificador QR Pasador o registrá tu mascota si ya lo tenés.
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-medium">
            <Link href="/comprar" className="text-aguara-orange hover:text-aguara-orange-deep">
              Comprar identificador
            </Link>
            <Link href="/como-funciona" className="text-aguara-orange hover:text-aguara-orange-deep">
              Cómo funciona
            </Link>
            <Link href="/faq" className="text-aguara-orange hover:text-aguara-orange-deep">
              FAQ
            </Link>
          </div>
        </div>

        {related.length > 0 ? (
          <aside className="mt-14 border-t border-stone-200 pt-10">
            <h2 className="text-lg font-semibold text-aguara-ink">También te puede interesar</h2>
            <ul className="mt-4 space-y-3">
              {related.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/blog/${item.slug}`}
                    className="text-sm font-medium text-aguara-orange hover:text-aguara-orange-deep"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </article>
    </MarketingShell>
  );
}
