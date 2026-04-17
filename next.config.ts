import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "assets.coingecko.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "logo.moralis.io",
      },
      {
        protocol: "https",
        hostname: "cdn.moralis.io",
      },
    ],
  },
};

export default nextConfig;
