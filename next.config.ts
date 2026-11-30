import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // googleapis clients are large; keep them out of the client bundle.
  serverExternalPackages: ["@googleapis/sheets", "google-auth-library"],
};

export default nextConfig;
