import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Interviewer-Ai",
    short_name: "Interviewer-Ai",
    description: "কথা বলে গবেষণা, গোছানো তথ্য। Research by conversation, organised data.",
    lang: "bn",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f3f6f5",
    theme_color: "#0b6b5c",
    categories: ["business", "productivity", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/logo.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "নতুন ইন্টারভিউ", short_name: "ইন্টারভিউ", url: "/interview", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "অ্যাডমিন", url: "/admin", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
