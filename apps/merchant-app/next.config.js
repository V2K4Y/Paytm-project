/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ["@repo/ui", "@repo/db", "@repo/store"],
  experimental: {
    serverComponentsExternalPackages: ["@prisma/client"],
  },
};
