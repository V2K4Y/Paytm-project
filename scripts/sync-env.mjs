import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const example = path.join(root, ".env.example");
const envPath = path.join(root, ".env");

if (!fs.existsSync(example)) {
  console.error("Missing .env.example");
  process.exit(1);
}

if (!fs.existsSync(envPath)) {
  fs.copyFileSync(example, envPath);
  console.log("Created .env from .env.example. Edit secrets before production use.");
}

const base = fs.readFileSync(envPath, "utf8");
const merchant = base.replace(
  'NEXTAUTH_URL="http://localhost:3001"',
  'NEXTAUTH_URL="http://localhost:3000"',
);

const targets = [
  ["apps/user-app/.env", base],
  ["apps/merchant-app/.env", merchant],
  ["apps/bank_webhook/.env", base],
  ["apps/worker/.env", base],
  ["packages/db/.env", base],
];

for (const [file, contents] of targets) {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, contents);
  console.log(`Wrote ${file}`);
}
