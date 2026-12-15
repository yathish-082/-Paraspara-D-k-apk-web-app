/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Native/node-only packages must not be bundled by the server compiler.
  serverExternalPackages: ["pdf-parse", "mammoth", "jszip", "node:sqlite"],
  experimental: {
    // Uploads can be a few MB; route handlers read them as FormData.
    serverActions: { bodySizeLimit: "25mb" },
  },
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
};

export default nextConfig;
