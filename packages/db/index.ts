import { PrismaClient } from "@prisma/client";

const FALLBACK_URL = "postgresql://paytm:paytm@localhost:5432/paytm?schema=public";

function withPool(raw: string) {
  const limit = process.env.PRISMA_CONNECTION_LIMIT || "10";
  const timeout = process.env.PRISMA_POOL_TIMEOUT || "10";
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", limit);
    if (!url.searchParams.has("pool_timeout")) url.searchParams.set("pool_timeout", timeout);
    return url.toString();
  } catch {
    return raw;
  }
}

function createClient(url: string) {
  return new PrismaClient({ datasources: { db: { url: withPool(url) } } });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  readDb?: PrismaClient;
};

function primaryUrl() {
  return process.env.DATABASE_URL || FALLBACK_URL;
}

export function replicaUrl() {
  const url = process.env.DATABASE_REPLICA_URL?.trim();
  if (!url || url === process.env.DATABASE_URL) return null;
  return url;
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient(primaryUrl());

export const readDb: PrismaClient =
  globalForPrisma.readDb ?? (replicaUrl() ? createClient(replicaUrl() as string) : prisma);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.readDb = readDb;
}

export default prisma;

export async function pingDatabase() {
  await prisma.$queryRaw`SELECT 1`;
}
