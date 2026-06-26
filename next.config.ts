import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        // Allow images from your Supabase project
        hostname: "*.supabase.co",
      },
    ],
  },
};

export default nextConfig;
