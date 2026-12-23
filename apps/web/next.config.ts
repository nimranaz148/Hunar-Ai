import path from "node:path";
import type { NextConfig } from "next";

// Fail at startup, not with silent requests to a guessed host. Next loads .env* before this file.
if (!process.env.NEXT_PUBLIC_API_URL) {
  throw new Error(
    "NEXT_PUBLIC_API_URL is not set. Add it to apps/web/.env.local (for example http://localhost:8000).",
  );
}

// Docker images (apps/web/Dockerfile) set NEXT_STANDALONE=1: the build then emits a
// self-contained server with only the traced files, instead of shipping all node_modules.
// The workspace root is the tracing root so packages/api-client is included.
const standalone = process.env.NEXT_STANDALONE === "1";

const nextConfig: NextConfig = {
  ...(standalone
    ? { output: "standalone" as const, outputFileTracingRoot: path.join(import.meta.dirname, "../..") }
    : {}),
  // These pages used to live at /users, /runs, /audit and /settings behind rewrites, which
  // made the server and client disagree on the path (hydration error #418). They now live
  // under /admin; the old paths redirect so existing bookmarks keep working.
  async redirects() {
    return ["users", "runs", "audit", "settings"].flatMap((page) => [
      { source: `/${page}`, destination: `/admin/${page}`, permanent: false },
      { source: `/${page}/:path*`, destination: `/admin/${page}/:path*`, permanent: false },
    ]);
  },
};

export default nextConfig;

