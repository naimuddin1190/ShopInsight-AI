import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The browser talks to one origin, so the login cookie is first-party.
  async rewrites() {
    const backend = (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");
    return [{ source: "/api/v1/:path*", destination: `${backend}/api/v1/:path*` }];
  },
  async redirects() {
    return [{ source: "/dashboard", destination: "/admin", permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
      // Google's sign-in popup must be able to answer this page; on plain http it also needs the full referrer.
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
      { key: "Referrer-Policy", value: process.env.VERCEL ? "strict-origin-when-cross-origin" : "no-referrer-when-downgrade" },
    ] }, {
      // A new app worker reaches phones at their next visit.
      source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }],
    }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
