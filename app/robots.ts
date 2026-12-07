import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/tutor",
          "/tutor/",
          "/clinica",
          "/clinica/",
          "/pacientes",
          "/pacientes/",
          "/api/",
          "/comprar/resultado",
          "/login",
          "/registro",
          "/tutor/login",
          "/tutor/registro",
          "/clinica/login",
          "/clinica/registro",
          "/admin/login",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
