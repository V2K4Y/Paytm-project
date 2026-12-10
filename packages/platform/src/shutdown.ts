import type { Server } from "node:http";
import { log } from "./log";

export function serveUntilStopped(server: Server, release: () => Promise<void>) {
  let stopped = false;
  const shutdown = (signal: string) => {
    if (stopped) return;
    stopped = true;
    log("info", "shutting down", { signal });
    const timer = setTimeout(() => {
      log("error", "forced exit after shutdown timeout");
      process.exit(1);
    }, 10_000);
    timer.unref();
    server.close((error) => {
      if (error) log("error", "server close failed", { error: error.message });
      void release()
        .catch((cause: unknown) => {
          log("error", "shutdown hook failed", {
            error: cause instanceof Error ? cause.message : "unknown",
          });
        })
        .finally(() => {
          clearTimeout(timer);
          process.exit(error ? 1 : 0);
        });
    });
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}
