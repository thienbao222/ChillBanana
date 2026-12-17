import type { MetadataRoute } from "next";

function getSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "https://chill-banana.vercel.app"
  ).replace(/\/+$/, "");
}

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const routes = [
    { path: "/", priority: 1.0, changeFrequency: "daily" as const },
    { path: "/tracking", priority: 0.9, changeFrequency: "daily" as const },
    { path: "/gui-hang-di-nhat", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/classic", priority: 0.6, changeFrequency: "weekly" as const },
    { path: "/dieu-khoan-dich-vu", priority: 0.5, changeFrequency: "monthly" as const },
    { path: "/chinh-sach-bao-mat", priority: 0.5, changeFrequency: "monthly" as const },
  ];

  return routes.map((r) => ({
    url: `${baseUrl}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
