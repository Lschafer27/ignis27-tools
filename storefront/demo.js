// The demo pack, drawn in code so the tool has something to show before you load your own: walkers (as animation
// sheets, so the first-frame pick shows), small items, and planets. MIT licence, Ignis27 Studios.
import { demoSheet } from "../walk-sheet/demo.js";
import { makeSurface, renderSphere, hueShift, hexRgb } from "../planet-forge/core.js";

// 12x12 items: one letter per pixel, "." clear. Each palette maps letters to colours.
const SHAPES = {
  gem: ["....oooo....", "...obbbbo...", "..obwbbbbo..", ".obwbbbbbdo.", "obbbbbbbbddo", ".obbbbbbddo.", "..obbbbddo..",
    "...obbbddo..", "....obddo...", ".....odo....", "......o.....", "............"],
  potion: ["....oooo....", "....occo....", ".....oo.....", "....owwo....", "...owbbbo...", "..owbbbbbo..", "..obbbbbbo..",
    "..obbbbbdo..", "..obbbbddo..", "...obdddo...", "....oooo....", "............"],
  coin: ["....oooo....", "..oobbbboo..", ".obwwbbbbdo.", ".obwbddbbdo.", "obbbdbbdbbdo", "obbbbddbbbdo", "obbbdbbdbbdo",
    "obbbbddbbbdo", ".obbbbbbbdo.", ".odbbbbbddo.", "..ooddddoo..", "....oooo...."],
  sword: ["..........oo", ".........owo", "........owbo", ".......owbo.", "......owbo..", ".....owbo...", "..o.owbo....",
    "..oowbo.....", "...occo.....", "..occoo.....", ".occo.......", ".oo........."],
  key: ["..oooo......", ".obbbbo.....", "obboobbo....", "obo..obo....", "obboobbo....", ".obbbbbo....", "..oobbbooooo",
    "....obbbbbbo", "....oooobobo", ".......obobo", ".......oo.o.", "............"],
  shield: ["oooooooooooo", "obbbbwwbbbbo", "obbbbwwbbbbo", "obbbbwwbbbbo", "owwwwwwwwwwo", "owwwwwwwwwwo", "obbbbwwbbbbo",
    ".obbbwwbbbo.", ".obbbwwbbbo.", "..obbwwbbo..", "...obwwbo...", "....oooo...."],
};
const PAL = [
  ["gem", "Ruby", "#e0435a"], ["gem", "Sapphire", "#3f7fe0"], ["gem", "Emerald", "#3fbf6a"], ["gem", "Topaz", "#f0b43c"],
  ["potion", "Health potion", "#e0435a"], ["potion", "Mana potion", "#4a6ff0"], ["potion", "Stamina potion", "#6fd36a"],
  ["coin", "Gold coin", "#f0c040"], ["coin", "Silver coin", "#b8c4d4"], ["sword", "Steel sword", "#c8d4e4"],
  ["sword", "Fire sword", "#ff7a3a"], ["key", "Brass key", "#d8a040"], ["key", "Crystal key", "#7ff0e8"],
  ["shield", "Oak shield", "#9a6a3a"], ["shield", "Royal shield", "#4a5ad0"],
];
function item(shape, base) {
  const rows = SHAPES[shape], c = hexRgb(base), s = 2;   // drawn at 12 px, stored on a 16 px canvas
  const col = { o: [30, 24, 36], b: c, d: c.map((v) => v * 0.62), w: c.map((v) => v + (255 - v) * 0.65), c: [120, 84, 50] };
  const img = { width: 16, height: 16, data: new Uint8ClampedArray(16 * 16 * 4) };
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === ".") return;
    const k = ((y + s) * 16 + x + s) * 4, v = col[ch];
    img.data[k] = v[0]; img.data[k + 1] = v[1]; img.data[k + 2] = v[2]; img.data[k + 3] = 255;
  }));
  return img;
}
/** The walker with its colours turned, as a different traveller. */
function walker(hue, strap) {
  const d = demoSheet({ strap }), img = { width: d.img.width, height: d.img.height, data: new Uint8ClampedArray(d.img.data) };
  if (hue) for (let i = 0; i < img.data.length; i += 4) {
    if (!img.data[i + 3]) continue;
    const [r, g, b] = hexRgb(hueShift("#" + [0, 1, 2].map((j) => img.data[i + j].toString(16).padStart(2, "0")).join(""), hue));
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b;
  }
  return img;
}

/** [{ path, img }] like a small pack folder: Demo_Pack/<Group>/<name>.png */
export function demoPack() {
  const out = [];
  [["Traveller", 0, true], ["Ranger", 110, false], ["Mystic", 200, true], ["Scout", 290, false], ["Wanderer", 40, false], ["Pilgrim", 160, true]]
    .forEach(([n, h, strap]) => out.push({ path: `Demo_Pack/Characters/${n.toLowerCase()}_walk.png`, img: walker(h, strap) }));
  for (const [shape, name, c] of PAL) out.push({ path: `Demo_Pack/Items/${name.toLowerCase().replace(/ /g, "_")}.png`, img: item(shape, c) });
  ["terran", "ocean", "desert", "ice", "rock", "lava", "storm", "toxic", "crystal", "gas"].forEach((kind, i) => {
    const s = makeSurface({ kind, seed: `demo-${i}`, width: 128, steps: 5 });
    out.push({ path: `Demo_Pack/Planets/${kind}_planet.png`, img: renderSphere(s, { size: 32, rot: 0.3, glow: 0.4 }) });
  });
  return out;
}
