/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath: "/admin",
  outputFileTracingRoot: __dirname,
  async rewrites() {
    const backend =
      process.env.BACKEND_URL ??
      process.env.NEXT_PUBLIC_API_URL ??
      "http://localhost:5000";
    return [
      {
        source: "/api/:path*",
        destination: `${backend}/api/:path*`,
        basePath: false,
      },
    ];
  },
};

module.exports = nextConfig;
