import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/login",
        "/onboarding",
        "/mfa-setup",
        "/feedback/",
        "/activities",
        "/admin",
        "/ai",
        "/analytics",
        "/automations",
        "/billing",
        "/calendar",
        "/customers",
        "/dashboard",
        "/demo",
        "/files",
        "/forecast",
        "/leads",
        "/notifications",
        "/pipeline",
        "/search",
        "/settings",
        "/tasks",
        "/team",
        "/teams",
        "/trash",
      ],
    },
    sitemap: "https://closeflowapp.de/sitemap.xml",
  };
}
