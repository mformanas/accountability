import type { NextConfig } from "next";

// The app is built as plain files (no server), so it can be hosted on GitHub Pages.
// NEXT_PUBLIC_BASE_PATH is the subfolder it's served from there, e.g. /accountability.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
};

export default nextConfig;
