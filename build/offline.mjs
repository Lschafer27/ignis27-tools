// Packs one tool into a single self-contained HTML file that works offline, even opened straight from disk
// (browsers refuse to load separate ES modules from file://). No dependencies.
//   node build/offline.mjs <tool> <out.html> [--home https://site/]
// Handles the module style used in this repo: `import { a, b as c } from "./x.js"`, `import * as X from "./x.js"` and
// `export function|const|async function`.
// Anything else (export default, export { }, re-exports) fails loudly rather than producing a broken file.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [tool, out, ...rest] = process.argv.slice(2);
if (!tool || !out) { console.error("usage: node build/offline.mjs <tool> <out.html> [--home URL]"); process.exit(2); }
const home = rest[rest.indexOf("--home") + 1] && rest.includes("--home") ? rest[rest.indexOf("--home") + 1] : "https://ignis27.itch.io";
const dir = join(ROOT, tool);

// ---- JavaScript: one scope per module, in dependency order ----
const order = [], seen = new Set();
const IMPORT = /^import\s*(?:\{([^}]*)\}|\*\s*as\s+([A-Za-z_$][\w$]*))\s*from\s*["']([^"']+)["'];?\s*$/gm;
function visit(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(IMPORT)) visit(resolve(dirname(file), m[3]));
  order.push(file);
}
const html0 = readFileSync(join(dir, "index.html"), "utf8");
const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(html0);
if (!entry) throw new Error("no module script tag in index.html");
visit(resolve(dir, entry[1]));

const idOf = (file) => "__m_" + relative(ROOT, file).replace(/[^a-z0-9]/gi, "_");
let js = "";
for (const file of order) {
  let src = readFileSync(file, "utf8");
  src = src.replace(IMPORT, (_, names, star, from) => {
    const target = idOf(resolve(dirname(file), from));
    if (star) return `const ${star} = ${target};`;
    const parts = names.split(",").map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\s+as\s+/, ": "));
    return `const { ${parts.join(", ")} } = ${target};`;
  });
  if (/^\s*import\s/m.test(src)) throw new Error(`${file}: unsupported import form`);
  const names = [];
  // `export const A = 1, B = 2;` would only export A: refuse it rather than ship a page that breaks offline.
  if (/^export\s+(const|let)\s+[A-Za-z_$][\w$]*\s*=[^;\n(){}[\]]*,\s*[A-Za-z_$][\w$]*\s*=/m.test(src)) throw new Error(`${file}: one name per export line, please`);
  src = src.replace(/^export\s+(async\s+function|function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => { names.push(name); return `${kind} ${name}`; });
  if (/^\s*export\s/m.test(src)) throw new Error(`${file}: unsupported export form`);
  js += `\n// ---- ${relative(ROOT, file).replace(/\\/g, "/")}\nconst ${idOf(file)} = (() => {\n${src}\nreturn { ${names.join(", ")} };\n})();\n`;
}
js = js.replace(/<\/script/gi, "<\\/script");

// ---- CSS: inline the stylesheets, and fonts as data URLs ----
let html = html0.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => {
  const file = resolve(dir, href);
  let css = readFileSync(file, "utf8").replace(/url\("?([^")]+\.woff2?)"?\)/g, (__, f) =>
    `url("data:font/woff;base64,${readFileSync(resolve(dirname(file), f)).toString("base64")}")`);
  return `<style>\n${css}\n</style>`;
});
// ---- pictures the tool ships in own/ (Rainlight's Cosy Rooms): packed in as data URLs, looked up by path ----
const packed = {};
if (existsSync(join(dir, "own"))) {
  for (const f of readdirSync(join(dir, "own"), { recursive: true }).map((x) => x.replace(/\\/g, "/")).filter((x) => x.endsWith(".jpg")).sort())
    packed[`own/${f}`] = `data:image/jpeg;base64,${readFileSync(join(dir, "own", f)).toString("base64")}`;
}
const files = Object.keys(packed).length ? `<script>globalThis.RAINLIGHT_FILES = ${JSON.stringify(packed)};</script>\n` : "";
html = html.replace(entry[0], () => `${files}<script type="module">${js}</script>`);   // a function: "$" patterns in js must stay literal
html = html.replace(/href="\/"/g, `href="${home}"`);
html = html.replace("</title>", " (offline)</title>");
mkdirSync(dirname(resolve(out)), { recursive: true });
writeFileSync(out, html);
console.log(`${tool}: ${order.length} modules -> ${out} (${Math.round(html.length / 1024)} KB)`);
