import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["mysql2"],
  async redirects() {
    return [
      {
        source: "/truyen/viet-huyen-su-ky",
        destination: "/truyen/viet-huyen-ky",
        permanent: true,
      },
      {
        source: "/truyen/viet-huyen-su-ky/:path*",
        destination: "/truyen/viet-huyen-ky/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
