// Every tool must bundle into one offline HTML file whose script compiles and has no imports left.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";

const ROOT = new URL("..", import.meta.url);
for (const tool of ["pixel-cleaner", "credits-builder", "walk-sheet", "planet-forge", "storefront", "unity-kit", "real-world-terminal", "doodle-desk", "rainlight"]) {
  test(`${tool} bundles into one offline file`, () => {
    const out = join(mkdtempSync(join(tmpdir(), "offline-")), `${tool}.html`);
    execFileSync(process.execPath, [new URL("build/offline.mjs", ROOT).pathname.replace(/^\/([A-Za-z]:)/, "$1"), tool, out]);
    const html = readFileSync(out, "utf8");
    const script = /<script type="module">([\s\S]*)<\/script>/.exec(html)[1];
    assert.ok(!/^\s*(import|export)\s/m.test(script), "no module syntax left");
    assert.doesNotThrow(() => new vm.Script(script));
    assert.ok(!/<link rel="stylesheet"/.test(html), "styles inlined");
    // tools on the shared stylesheet carry its font inline (Rainlight has its own, font-free stylesheet)
    if (readFileSync(new URL(`${tool}/index.html`, ROOT), "utf8").includes("shared/tool.css")) assert.match(html, /data:font\/woff;base64,/);
  });
}
