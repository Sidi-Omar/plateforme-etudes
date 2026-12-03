import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 1.5.1: `npm run demo` builds into .next-demo so a running `npm run dev` (.next) is never overwritten.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  experimental: {
    // Logo uploads: a file the browser could not shrink (e.g. a large SVG) still reaches the action,
    // which answers with a readable error instead of a crashed page. Vercel caps bodies at 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
