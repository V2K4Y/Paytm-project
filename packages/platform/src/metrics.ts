type Labels = Record<string, string>;

type CounterKey = string;

const counters = new Map<CounterKey, { name: string; labels: Labels; value: number }>();
const histograms = new Map<
  CounterKey,
  { name: string; labels: Labels; buckets: number[]; counts: number[]; sum: number; count: number }
>();

const DEFAULT_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500];

function seriesKey(name: string, labels: Labels) {
  const parts = Object.keys(labels)
    .sort()
    .map((key) => `${key}=${labels[key] ?? ""}`);
  return `${name}|${parts.join(",")}`;
}

export function inc(name: string, labels: Labels = {}, by = 1) {
  const id = seriesKey(name, labels);
  const existing = counters.get(id);
  if (existing) existing.value += by;
  else counters.set(id, { name, labels, value: by });
}

export function observe(name: string, value: number, labels: Labels = {}, buckets = DEFAULT_BUCKETS) {
  const id = seriesKey(name, labels);
  let hist = histograms.get(id);
  if (!hist) {
    hist = { name, labels, buckets: [...buckets], counts: buckets.map(() => 0), sum: 0, count: 0 };
    histograms.set(id, hist);
  }
  hist.sum += value;
  hist.count += 1;
  for (let i = 0; i < hist.buckets.length; i += 1) {
    const bound = hist.buckets[i];
    if (bound !== undefined && value <= bound) {
      const current = hist.counts[i] ?? 0;
      hist.counts[i] = current + 1;
    }
  }
}

function renderLabels(labels: Labels, extra?: Labels) {
  const merged = { ...labels, ...extra };
  const keys = Object.keys(merged).sort();
  if (keys.length === 0) return "";
  const body = keys
    .map((key) => {
      const raw = merged[key] ?? "";
      const escaped = raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
      return `${key}="${escaped}"`;
    })
    .join(",");
  return `{${body}}`;
}

export function renderMetrics() {
  const lines: string[] = [];
  const counterNames = new Set<string>();
  for (const counter of counters.values()) counterNames.add(counter.name);
  for (const name of counterNames) {
    lines.push(`# TYPE ${name} counter`);
    for (const counter of counters.values()) {
      if (counter.name !== name) continue;
      lines.push(`${name}${renderLabels(counter.labels)} ${counter.value}`);
    }
  }
  const histNames = new Set<string>();
  for (const hist of histograms.values()) histNames.add(hist.name);
  for (const name of histNames) {
    lines.push(`# TYPE ${name} histogram`);
    for (const hist of histograms.values()) {
      if (hist.name !== name) continue;
      for (let i = 0; i < hist.buckets.length; i += 1) {
        const bound = hist.buckets[i];
        lines.push(`${name}_bucket${renderLabels(hist.labels, { le: String(bound) })} ${hist.counts[i] ?? 0}`);
      }
      lines.push(`${name}_bucket${renderLabels(hist.labels, { le: "+Inf" })} ${hist.count}`);
      lines.push(`${name}_sum${renderLabels(hist.labels)} ${hist.sum}`);
      lines.push(`${name}_count${renderLabels(hist.labels)} ${hist.count}`);
    }
  }
  lines.push(`# TYPE process_uptime_seconds gauge`);
  lines.push(`process_uptime_seconds ${Math.floor(process.uptime())}`);
  return `${lines.join("\n")}\n`;
}

export function metricsAuthorized(authorization: string | null) {
  const token = process.env.METRICS_TOKEN?.trim();
  if (!token) return true;
  return authorization === `Bearer ${token}`;
}
