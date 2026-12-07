import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server PDF for Athlete Portfolio (app/api/portfolio/pdf): keep headless Chromium out of the bundle
  // and ship its compressed binary with that one function.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: { "/api/portfolio/pdf": ["./node_modules/@sparticuz/chromium/bin/**"] },
  images: {
    // Posters may also live in the project's public Supabase Storage buckets.
    remotePatterns: [new URL("https://bqyokjwuxyzyiripijbs.supabase.co/storage/v1/object/public/**")],
  },
};

export default nextConfig;
