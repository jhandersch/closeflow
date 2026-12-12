import type { MetadataRoute } from "next";

const publicPages = ["/", "/pricing", "/agb", "/datenschutz", "/impressum", "/cookies"];

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.map((pathname) => ({
    url: `https://closeflowapp.de${pathname}`,
    changeFrequency: "monthly",
  }));
}
