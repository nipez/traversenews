import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

initOpenNextCloudflareForDev();

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [],
    unoptimized: true,
  },
  /**
   * Permanent 301s for GSC 404s / republished stories.
   * Query strings are preserved by Next. Worker also short-circuits these
   * in cloudflare-worker.ts so production never pays OpenNext cost first.
   */
  async redirects() {
    return [
      {
        source: "/unsubscribe",
        destination: "/email/unsubscribe",
        statusCode: 301,
      },
      {
        source: "/story/south-airport-sewer-main-break",
        destination: "/story/south-airport-westbound-reopens",
        statusCode: 301,
      },
    ];
  },
};

export default nextConfig;
