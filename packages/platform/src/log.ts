type Level = "info" | "warn" | "error";

export function log(level: Level, msg: string, fields?: Record<string, unknown>) {
  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg,
    service: process.env.SERVICE_NAME || "paytm",
  };
  if (fields) {
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) entry[key] = value;
    }
  }
  let line: string;
  try {
    line = JSON.stringify(entry);
  } catch {
    line = JSON.stringify({ ts: entry.ts, level, msg, service: entry.service });
  }
  if (level === "error") console.error(line);
  else console.log(line);
}
