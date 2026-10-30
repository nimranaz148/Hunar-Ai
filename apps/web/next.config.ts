import type { NextConfig } from "next";

// Fail at startup, not with silent requests to a guessed host. Next loads .env* before this file.
if (!process.env.NEXT_PUBLIC_API_URL) {
  throw new Error(
    "NEXT_PUBLIC_API_URL is not set. Add it to apps/web/.env.local (for example http://localhost:8000).",
  );
}

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/admin/runs",
        destination: "/runs",
      },
      {
        source: "/admin/runs/:path*",
        destination: "/runs/:path*",
      },
      {
        source: "/admin/audit",
        destination: "/audit",
      },
      {
        source: "/admin/users",
        destination: "/users",
      },
      {
        source: "/admin/settings",
        destination: "/settings",
      },
    ];
  },
};

export default nextConfig;

