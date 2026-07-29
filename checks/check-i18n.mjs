import fs from "fs";
import path from "path";

const src = fs.readFileSync("src/i18n.jsx", "utf8");
// Slice the two dictionaries out of the literal.
const grab = (lang) => {
  const start = src.indexOf(`  ${lang}: {`);
  const end = src.indexOf("\n  },", start);
  const body = src.slice(start, end);
  return new Set([...body.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]));
};
const en = grab("en"), he = grab("he");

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
process.exit(missingEn.length || missingHe.length || onlyEn.length || onlyHe.length ? 1 : 0);
