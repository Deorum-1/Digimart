/** @type {import('next').NextConfig} */
const API =
  process.env.BACKEND_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:5000";
const ADMIN = process.env.ADMIN_URL ?? "http://localhost:3001";

const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      { source: "/admin/:path*", destination: `${ADMIN}/admin/:path*` },
    ];
  },
};

module.exports = nextConfig;
