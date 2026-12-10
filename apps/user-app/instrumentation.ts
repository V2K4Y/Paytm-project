export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  process.env.SERVICE_NAME ||= "user-app";
  const { disconnectRedis } = await import("@repo/platform/redis");
  const { log } = await import("@repo/platform/log");
  const shutdown = async (signal: string) => {
    log("info", "shutting down", { signal });
    await disconnectRedis();
    const db = await import("@repo/db/client");
    await db.default.$disconnect();
    if (db.readDb !== db.default) await db.readDb.$disconnect();
  };
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
}
