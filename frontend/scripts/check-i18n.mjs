// Fails (exit 1) when a translation key used in src/ is missing from en.json or ml.json,
// or when en.json and ml.json do not have the same keys. Run: npm run check:i18n
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const load = (lng) => JSON.parse(readFileSync(join(SRC, "i18n", `${lng}.json`), "utf8"));
const flatten = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(jsx?|tsx?)$/.test(f) ? [p] : [];
});

const used = new Set();
for (const file of files(SRC)) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/\bt\(\s*"([A-Za-z0-9_.]+)"/g)) used.add(m[1]);
  for (const m of text.matchAll(/(?:label|title):\s*"((?:nav|home)\.[A-Za-z0-9_]+)"/g)) used.add(m[1]);
}

const problems = [];
const sets = { en: new Set(flatten(load("en"))), ml: new Set(flatten(load("ml"))) };
const has = (set, key) => set.has(key) || (set.has(`${key}_one`) && set.has(`${key}_other`));
for (const key of used) for (const [lng, set] of Object.entries(sets)) if (!has(set, key)) problems.push(`${lng}.json is missing "${key}"`);
for (const key of sets.en) if (!sets.ml.has(key)) problems.push(`ml.json is missing "${key}" (present in en.json)`);
for (const key of sets.ml) if (!sets.en.has(key)) problems.push(`en.json is missing "${key}" (present in ml.json)`);

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} translation problem(s).`);
  process.exit(1);
}
console.log(`i18n ok: ${used.size} keys used, ${sets.en.size} keys in each language.`);
