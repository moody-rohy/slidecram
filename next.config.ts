import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fonts read from disk by the Open Graph image routes.
  outputFileTracingIncludes: {
    "/opengraph-image": ["./lib/og/fonts/**"],
    "/deck/[id]/opengraph-image": ["./lib/og/fonts/**"],
  },
};

export default nextConfig;
