import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // `npm run dev` compiles from the files on disk each time it starts, instead of
    // reusing saved results. The first page is a little slower. Builds are unaffected.
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
