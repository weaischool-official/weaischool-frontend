/** @type {import('next').NextConfig} */

// <slug>.<NEXT_PUBLIC_ROOT_DOMAIN> is a school's own address: anything outside /school/... goes to that
// school's login. Paths stay /school/<slug>/... because the API client reads the school from the path.
const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
const schoolHost = root && [
  {
    type: "host",
    value: `(?<slug>(?!(?:www|admin|api|app|mail)\\.)[a-z0-9-]+)\\.${root.replace(/\./g, "\\.")}(?::\\d+)?`,
  },
];

// Security headers on every page. connect-src = only our API, so a script injected into a page can't
// send a token anywhere else; frame-ancestors 'none' = no clickjacking of panel buttons.
// shortcut: script-src keeps 'unsafe-inline' (Next's inline boot scripts); nonces need a proxy file, later.
const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL || "https://weaischool-backend.onrender.com/api/v1").origin;
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin}${dev ? " ws: http://localhost:* http://127.0.0.1:*" : ""}`,
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: true,
  },
  async redirects() {
    if (!schoolHost) return [];
    return ["/", "/:path((?!school/|_next/|.*\\.).*)"].map((source) => ({
      source,
      has: schoolHost,
      destination: "/school/:slug/login",
      permanent: false,
    }));
  },
};

export default nextConfig;
