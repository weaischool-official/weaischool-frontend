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

const nextConfig = {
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
