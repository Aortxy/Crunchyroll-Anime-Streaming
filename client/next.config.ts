import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    // Repo ini tidak menyertakan konfigurasi ESLint yang lengkap untuk build Vercel.
    ignoreDuringBuilds: true,
  },
  experimental: {
    optimizePackageImports: ["react-icons"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "yvhyyrgnjekpdcaqlufo.supabase.co" },
    ],
  },
};

export default nextConfig;
