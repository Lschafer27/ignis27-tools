// Star Map Kit is Python: these tests run the real CLI (skipped if no Python 3.8+ is found) and check what it builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import vm from "node:vm";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const KIT = join(ROOT, "star-map-kit", "starmap.py");
const PY = ["python3", "python", "py"].find((p) => {
  const r = spawnSync(p, ["-c", "import sys; assert sys.version_info >= (3, 8)"], { encoding: "utf8" });
  return r.status === 0;
});
const skip = PY ? false : "no Python 3.8+ on PATH";
const kit = (...args) => spawnSync(PY, ["-I", KIT, ...args], { encoding: "utf8" });
const tmp = () => mkdtempSync(join(tmpdir(), "starmap-"));

function* htmlFiles(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* htmlFiles(p);
    else if (n.endsWith(".html")) yield p;
  }
}

test("assets/planet.js is Planet Forge's core.js, unchanged", () => {
  assert.equal(readFileSync(join(ROOT, "star-map-kit/assets/planet.js"), "utf8"), readFileSync(join(ROOT, "planet-forge/core.js"), "utf8"));
});

test("the example builds, and every local link and asset in it exists", { skip }, () => {
  const dir = tmp();
  assert.equal(kit("new", dir).status, 0);
  const r = kit("build", join(dir, "worlds.json"));
  assert.equal(r.status, 0, r.stderr);
  const site = join(dir, "site");
  const data = JSON.parse(readFileSync(join(dir, "worlds.json"), "utf8"));
  for (const w of data.worlds) assert.ok(existsSync(join(site, "worlds", w.id, "index.html")), w.id);
  assert.ok(existsSync(join(site, "credits/index.html")));
  assert.ok(existsSync(join(site, "assets/fonts/OFL-Orbitron.txt")));
  let checked = 0;
  for (const page of htmlFiles(site)) {
    const html = readFileSync(page, "utf8");
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|#)/.test(url)) continue;
      const target = resolve(dirname(page), url.split("#")[0]);
      assert.ok(existsSync(target), `${page.slice(site.length)} -> ${url}`);
      checked++;
    }
    assert.ok(!/(?:href|src)="\//.test(html), "links are relative, so the site works from any folder or from disk");
  }
  assert.ok(checked > 50);
});

test("the bundled script compiles and exposes Planet Forge", { skip }, () => {
  const dir = tmp();
  kit("new", dir); kit("build", join(dir, "worlds.json"));
  const js = readFileSync(join(dir, "site/assets/starmap.js"), "utf8");
  assert.ok(!/^\s*(import|export)\s/m.test(js), "a classic script, so pages work from file://");
  const ctx = vm.createContext({ Math, Uint8ClampedArray, Float32Array, Uint8Array, Uint16Array, Int32Array, Array, Object, Map, Set, Number, String, JSON });
  new vm.Script(js.slice(0, js.indexOf("})();") + 5)).runInContext(ctx);
  assert.equal(typeof vm.runInContext("PlanetForge.makeSurface", ctx), "function");
});

test("map data is embedded safely and places every world inside the map", { skip }, () => {
  const dir = tmp();
  kit("new", dir); kit("build", join(dir, "worlds.json"));
  const html = readFileSync(join(dir, "site/index.html"), "utf8");
  const blob = JSON.parse(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/.exec(html)[1]);
  const ids = Object.keys(blob.worlds);
  assert.equal(ids.length, 9);
  for (const id of ids) {
    const m = new RegExp(`data-id="${id}"[^>]*style="left:([\\d.]+)%;top:([\\d.]+)%`).exec(html);
    assert.ok(m, id);
    assert.ok(+m[1] > 0 && +m[1] < 100 && +m[2] > 0 && +m[2] < 100, `${id} at ${m[1]}%, ${m[2]}%`);
  }
});

test("own textures and images are copied and linked from every page depth", { skip }, () => {
  const dir = tmp();
  mkdirSync(join(dir, "art"));
  // an 8x4 orange PNG
  writeFileSync(join(dir, "art", "surface.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAIAAAA8r+mnAAAAFElEQVR4nGM8EaXBgA0wYRUlSwIAgOgBUnkLngwAAAAASUVORK5CYII=", "base64"));
  writeFileSync(join(dir, "worlds.json"), JSON.stringify({
    site: { title: "Texture Test", theme: "ember" },
    worlds: [{ title: "Alpha", texture: "art/surface.png", image: "art/surface.png", size: 96 }, { title: "Beta" }],
  }));
  assert.equal(kit("build", join(dir, "worlds.json")).status, 0);
  const home = readFileSync(join(dir, "site/index.html"), "utf8");
  const page = readFileSync(join(dir, "site/worlds/alpha/index.html"), "utf8");
  assert.match(home, /background-image:url\('media\/surface\.png'\)/);
  assert.match(page, /background-image:url\('\.\.\/\.\.\/media\/surface\.png'\)/);
  assert.match(page, /src="\.\.\/\.\.\/media\/surface\.png"/);
  assert.ok(existsSync(join(dir, "site/media/surface.png")));
});

test("mistakes are explained in plain words", { skip }, () => {
  const dir = tmp(), f = join(dir, "worlds.json");
  const fails = (data, re) => {
    writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data));
    const r = kit("build", f, "-o", join(dir, "out"));
    assert.equal(r.status, 1);
    assert.match(r.stderr, re);
  };
  fails("{ nope", /not valid JSON \(line 1/);
  fails({ worlds: [] }, /needs a "worlds" list/);
  fails({ worlds: [{ tagline: "x" }] }, /World 1 has no title/);
  fails({ worlds: [{ title: "A" }, { title: "a" }] }, /share the id "a"/);
  fails({ worlds: [{ title: "A", planet: { kind: "cheese" } }] }, /planet kind "cheese"/);
  fails({ worlds: [{ title: "A", size: "huge" }] }, /size must be small, medium, large/);
  fails({ worlds: [{ title: "A", sector: "x" }] }, /sector "x" is not in/);
  fails({ site: { theme: "neon" }, worlds: [{ title: "A" }] }, /not a theme/);
  fails({ worlds: [{ title: "A", image: "missing.png" }] }, /image "missing.png" not found/);
});

test("build never overwrites a folder it didn't make", { skip }, () => {
  const dir = tmp();
  kit("new", dir);
  mkdirSync(join(dir, "mine"));
  writeFileSync(join(dir, "mine", "keep.txt"), "important");
  const r = kit("build", join(dir, "worlds.json"), "-o", join(dir, "mine"));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /didn't make/);
  assert.equal(readFileSync(join(dir, "mine", "keep.txt"), "utf8"), "important");
  assert.equal(kit("build", join(dir, "worlds.json")).status, 0);
  assert.equal(kit("build", join(dir, "worlds.json")).status, 0, "rebuilding its own folder is fine");
});

test("every mistake is listed at once, and likely typos get a guess", { skip }, () => {
  const dir = tmp(), f = join(dir, "worlds.json");
  writeFileSync(f, JSON.stringify({ site: { theme: "neon", tittle: "x" }, worlds: [{ title: "A", planet: { kind: "deset" } }, { title: "B", size: "huge" }] }));
  const r = kit("build", f, "-o", join(dir, "out"));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /3 things to fix/);
  assert.match(r.stderr, /Did you mean "desert"/);
  assert.match(r.stderr, /"tittle" is not a field the kit reads \(did you mean "title"\?\)/);
});

test("bad link addresses and missing images are in the same list as everything else", { skip }, () => {
  const dir = tmp(), f = join(dir, "worlds.json");
  writeFileSync(f, JSON.stringify({
    site: { links: [{ label: "Shop", url: "htp:/bad" }], credits: [{ who: "Font", what: "x", licence: "OFL", url: "www.fonts.example" }] },
    worlds: [{ title: "A", planet: { kind: "deset" }, image: "nope.png",
      links: [{ label: "Play", url: "https://example.itch.io/a" }, { label: "Mail", url: "mailto:hi@example.com" }, { label: "Here", url: "credits/" }, { label: "Bad", url: "https//x.com" }] }],
  }));
  const r = kit("build", f, "-o", join(dir, "out"));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /5 things to fix/);
  assert.match(r.stderr, /"htp:\/bad" starts with "htp:" \(did you mean "http:"\?\)/);
  assert.match(r.stderr, /"www\.fonts\.example" needs https:\/\/ in front/);
  assert.match(r.stderr, /image "nope\.png" not found/);
  assert.match(r.stderr, /link "Bad": "https\/\/x\.com" is missing the colon in https:\/\//);
  assert.doesNotMatch(r.stderr, /"Play"|"Mail"|"Here"/, "good links pass");
});
