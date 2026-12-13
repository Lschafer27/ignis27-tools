// A small walker drawn in code for the demo: 3 frames x 3 rows (down, left, up) of 24x32. There is no right-facing row
// on purpose, so the demo shows mirroring; the satchel strap across the front is the one-sided detail it flags.
import { blank } from "./core.js";

const C = {
  ink: [34, 26, 40], skin: [242, 196, 156], skinD: [214, 160, 122], hair: [120, 66, 40], hairD: [86, 46, 30],
  shirt: [70, 140, 210], shirtD: [46, 98, 160], pants: [64, 60, 90], boot: [92, 58, 40], bag: [196, 140, 60], bagD: [150, 100, 40],
};

function px(img, x, y, c) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
}
function rect(img, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(img, x + i, y + j, c); }
function outline(img, ox, oy, w, h) {
  const solid = (x, y) => x >= 0 && y >= 0 && x < img.width && y < img.height && img.data[(y * img.width + x) * 4 + 3] > 0;
  const add = [];
  for (let y = oy; y < oy + h; y++)
    for (let x = ox; x < ox + w; x++)
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) add.push([x, y]);
  for (const [x, y] of add) px(img, x, y, C.ink);
}

function walker(img, ox, oy, dir, step, strap) {
  const bob = step === 1 ? 0 : 1;            // the body dips on the passing frames
  const legA = step === 0 ? -2 : step === 2 ? 2 : 0;
  const y0 = oy + 2 + bob;
  if (dir === "left") {
    // legs (side view: one forward, one back)
    rect(img, ox + 10 + legA, y0 + 20, 3, 6, C.pants); rect(img, ox + 11 - legA, y0 + 20, 3, 6, C.pants);
    rect(img, ox + 9 + legA, y0 + 26, 4, 2, C.boot); rect(img, ox + 10 - legA, y0 + 26, 4, 2, C.boot);
    rect(img, ox + 9, y0 + 11, 7, 10, C.shirt); rect(img, ox + 14, y0 + 11, 2, 10, C.shirtD);
    rect(img, ox + 15, y0 + 13, 4, 6, C.bag); rect(img, ox + 15, y0 + 13, 4, 1, C.bagD);   // satchel on the back: one-sided
    rect(img, ox + 11 - legA / 2, y0 + 13, 2, 6, C.skin);                                     // arm swing
    rect(img, ox + 8, y0 + 2, 8, 9, C.skin); rect(img, ox + 8, y0 + 8, 2, 2, C.skinD);
    rect(img, ox + 9, y0 + 1, 8, 3, C.hair); rect(img, ox + 13, y0 + 3, 4, 5, C.hair); rect(img, ox + 15, y0 + 4, 2, 4, C.hairD);
    px(img, ox + 9, y0 + 5, C.ink);
  } else {
    const up = dir === "up";
    rect(img, ox + 8, y0 + 20 + (legA > 0 ? -1 : 0), 3, 6, C.pants); rect(img, ox + 13, y0 + 20 + (legA < 0 ? -1 : 0), 3, 6, C.pants);
    rect(img, ox + 8, y0 + 26 + (legA > 0 ? -1 : 0), 3, 2, C.boot); rect(img, ox + 13, y0 + 26 + (legA < 0 ? -1 : 0), 3, 2, C.boot);
    rect(img, ox + 7, y0 + 11, 10, 10, up ? C.shirtD : C.shirt);
    rect(img, ox + 5, y0 + 12 + (legA < 0 ? 1 : 0), 2, 7, C.skin); rect(img, ox + 17, y0 + 12 + (legA > 0 ? 1 : 0), 2, 7, C.skin);
    if (up) rect(img, ox + 8, y0 + 13, 8, 6, C.bag);   // the satchel from behind
    rect(img, ox + 7, y0 + 2, 10, 9, C.skin);
    rect(img, ox + 7, y0 + 1, 10, up ? 9 : 3, C.hair); rect(img, ox + 7, y0 + 3, 1, up ? 7 : 4, C.hairD); rect(img, ox + 16, y0 + 3, 1, up ? 7 : 4, C.hairD);
    if (!up) {
      px(img, ox + 9, y0 + 6, C.ink); px(img, ox + 14, y0 + 6, C.ink); rect(img, ox + 11, y0 + 8, 2, 1, C.skinD);
      if (strap) {
        for (let i = 0; i < 9; i++) rect(img, ox + 8 + i, y0 + 11 + i, 2, 1, C.bagD);   // satchel strap over one shoulder: one-sided
        rect(img, ox + 16, y0 + 18, 3, 4, C.bag);                                       // the satchel at the hip
      }
    }
  }
}

export function demoSheet({ strap = true } = {}) {
  const fw = 24, fh = 32, dirs = ["down", "left", "up"];
  const img = blank(fw * 3, fh * dirs.length);
  dirs.forEach((d, r) => { for (let c = 0; c < 3; c++) walker(img, c * fw, r * fh, d, c, strap); });
  outline(img, 0, 0, img.width, img.height);
  return { img, name: "demo-walker", assign: { down: 0, left: 1, up: 2 }, fw, fh };
}
