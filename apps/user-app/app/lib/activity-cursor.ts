export type ActivitySource = "p2p" | "hold" | "onramp";

const sourceRank: Record<ActivitySource, number> = { p2p: 0, hold: 1, onramp: 2 };

export type ActivityCursor = {
  t: number;
  s: ActivitySource;
  i: number;
};

// Newer items sort first. At the same millisecond, peer transfers sort ahead of
// holds, holds sort ahead of deposits, and a higher id sorts ahead of a lower id.
export function compareActivity(a: ActivityCursor, b: ActivityCursor) {
  if (a.t !== b.t) return a.t > b.t ? -1 : 1;
  if (a.s !== b.s) return sourceRank[a.s] - sourceRank[b.s];
  if (a.i !== b.i) return a.i > b.i ? -1 : 1;
  return 0;
}

export function isOlderThan(item: ActivityCursor, cursor: ActivityCursor) {
  return compareActivity(item, cursor) > 0;
}

export function encodeCursor(cursor: ActivityCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export function decodeCursor(value: string): ActivityCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Partial<ActivityCursor>;
    if (typeof parsed.t !== "number" || !Number.isFinite(parsed.t)) return null;
    if (parsed.s !== "p2p" && parsed.s !== "hold" && parsed.s !== "onramp") return null;
    if (typeof parsed.i !== "number" || !Number.isInteger(parsed.i) || parsed.i < 0) return null;
    return { t: parsed.t, s: parsed.s, i: parsed.i };
  } catch {
    return null;
  }
}
