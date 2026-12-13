// Fails if a private name, machine name, local path or unreleased title shows up in the repo's text files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const SKIP = new Set([".git", "node_modules", "_samples"]);
const TEXT = new Set([".js", ".mjs", ".html", ".css", ".md", ".json", ".txt", ""]);
const PATTERNS = [/\bLogan\b/, /Schafer/i, /Starshine/, /\bPenny\b/, /\bSanct\b/, /DESKTOP-\w+/, /192\.168\./, /\.ts\.net/,
  /@gmail/i, /BetaShare/, /[A-Z]:[\/](Users|Projects)/, /Kingpins/, /Hollow Hours/, /Terra Avstra/, /IgnisPyr/, /Lschafer/i];

function* files(dir) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (TEXT.has(extname(n)) && !p.endsWith("leak_scan.test.mjs")) yield p;
  }
}

test("no private names, paths or unreleased titles", () => {
  const hits = [];
  for (const f of files(ROOT)) {
    const text = readFileSync(f, "utf8").replaceAll("github.com/Lschafer27/ignis27-tools", "");   // the public repo itself
    for (const re of PATTERNS) if (re.test(text)) hits.push(`${f.slice(ROOT.length)}: ${re}`);
  }
  assert.deepEqual(hits, []);
});
