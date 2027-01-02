import type { NextConfig } from "next";

// The app is built as plain files (no server), so it can be hosted on GitHub Pages.
// NEXT_PUBLIC_BASE_PATH is the subfolder it's served from there, e.g. /accountability.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  // A page whose file ends in .test.tsx exists on the test site only (the design page, app/design/page.test.tsx).
  pageExtensions: process.env.NEXT_PUBLIC_SITE === "test" ? ["test.tsx", "tsx", "ts", "jsx", "js"] : ["tsx", "ts", "jsx", "js"],
};

export default nextConfig;
