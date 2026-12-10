/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ["@repo/ui", "@repo/db", "@repo/validators", "@repo/store", "@repo/platform"],
  experimental: {
    instrumentationHook: true,
    serverComponentsExternalPackages: ["@prisma/client", "bcrypt", "ioredis"],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push({ ioredis: "commonjs ioredis" });
    }
    return config;
  },
};
