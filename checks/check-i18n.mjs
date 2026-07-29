/**
 * i18n audit.  npm run check:i18n
 *
 * Three things: every t() key in src resolves in both dictionaries, both
 * dictionaries hold the same set of keys, and neither declares a key twice.
 */
import fs from "fs";
import path from "path";

const src = fs.readFileSync("src/i18n.jsx", "utf8");

/** Keys in declaration order, so duplicates survive to be counted. */
const keysOf = (lang) => {
  const start = src.indexOf(`  ${lang}: {`);
  const end = src.indexOf("\n  },", start);
  return [...src.slice(start, end).matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]);
};

/**
 * A duplicate key inside one dictionary is silent: a JS object literal takes the
 * last value, so pasting a Hebrew block into the English dictionary leaves every
 * English string reading Hebrew and nothing fails. Checked because it happened.
 */
const dupesIn = (lang) => {
  const seen = new Set();
  const dupes = new Set();
  for (const k of keysOf(lang)) {
    if (seen.has(k)) dupes.add(k);
    seen.add(k);
  }
  return [...dupes];
};

const en = new Set(keysOf("en")), he = new Set(keysOf("he"));
const enDupes = dupesIn("en"), heDupes = dupesIn("he");

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.jsx?$/.test(f.name)) files.push(p);
  }
})("src");

const used = new Map();
for (const f of files) {
  const txt = fs.readFileSync(f, "utf8");
  for (const m of txt.matchAll(/\bt\(\s*"([a-zA-Z0-9._]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], f);
  }
}

const missingEn = [...used].filter(([k]) => !en.has(k));
const missingHe = [...used].filter(([k]) => !he.has(k));
const onlyEn = [...en].filter((k) => !he.has(k));
const onlyHe = [...he].filter((k) => !en.has(k));

console.log(`en keys: ${en.size}   he keys: ${he.size}`);
console.log(`t() keys referenced in src: ${used.size}`);
console.log(`missing from en: ${missingEn.length}`, missingEn.map(([k, f]) => `${k} (${f})`));
console.log(`missing from he: ${missingHe.length}`, missingHe.map(([k, f]) => `${k} (${f})`));
console.log(`en-only: ${onlyEn.length}`, onlyEn);
console.log(`he-only: ${onlyHe.length}`, onlyHe);
console.log(`declared twice in en: ${enDupes.length}`, enDupes);
console.log(`declared twice in he: ${heDupes.length}`, heDupes);

const fails = missingEn.length + missingHe.length + onlyEn.length + onlyHe.length +
              enDupes.length + heDupes.length;
console.log(fails ? `\n${fails} i18n problem(s)` : "\ni18n clean");
process.exit(fails ? 1 : 0);
