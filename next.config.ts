import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // app/page.tsx checks which logo files exist in public/logos at request time.
  // On Vercel, public/ is served from the CDN and is not part of the function
  // bundle unless traced explicitly, so include the logos folder for "/".
  outputFileTracingIncludes: {
    "/": ["./public/logos/**/*"],
  },
};

export default nextConfig;
