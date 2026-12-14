import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Points next-intl at the per-request locale/messages resolver. See docs/I18N_GUIDE.md.
const withNextIntl = createNextIntlPlugin("./lib/i18n/request.ts");

// Optional same-origin API proxy. When API_PROXY_TARGET is set (the Django
// server's origin, e.g. https://greenguard-api.onrender.com), requests to
// /api/v1/* on this site are forwarded there, so NEXT_PUBLIC_API_BASE_URL
// can be the relative "/api/v1". The browser then sees the auth cookies as
// first-party: Safari (and any browser blocking third-party cookies) would
// otherwise drop them when the frontend and API are on different sites.
// Read at build time. Unset (local dev, CI): no proxy, nothing changes.
const apiProxyTarget = process.env.API_PROXY_TARGET?.trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Produces a minimal `.next/standalone` server bundle so the Docker image
  // doesn't need to ship node_modules/ or the full build cache. Has no
  // effect on `next dev` or a plain `next build` outside Docker.
  output: "standalone",
  ...(apiProxyTarget && {
    // Django's URLs end in "/". Without this, Next 308-redirects
    // /api/v1/auth/login/ to /api/v1/auth/login before the rewrite runs,
    // and the POST body is lost on Django's APPEND_SLASH redirect.
    skipTrailingSlashRedirect: true,
    // The Next server's proxy gives up after 30 s by default, but soil
    // analysis may take up to 120 s (MODULE2_ANALYZE_TIMEOUT_MS) when an AI
    // module is waking up. On Vercel the CDN's own limit (120 s) applies.
    experimental: { proxyTimeout: 125_000 },
    async rewrites() {
      return [
        { source: "/api/v1/:path*/", destination: `${apiProxyTarget}/api/v1/:path*/` },
        { source: "/api/v1/:path*", destination: `${apiProxyTarget}/api/v1/:path*` },
      ];
    },
  }),
};

export default withNextIntl(nextConfig);
