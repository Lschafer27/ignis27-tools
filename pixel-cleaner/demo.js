// A made-up "AI pixel art" image for the demo button: a 16x16 potion drawn at a 9.4 px cell size, offset, softly
// blurred and noisy, on a warm gradient background. Drawn here so the tool ships with no third-party art.
const ART = [
  "................",
  "......kkkk......",
  "......kwwk......",
  ".......kk.......",
  "......kbbk......",
  ".....kbbbbk.....",
  "....kppppppk....",
  "...kpPPppppPk...",
  "..kpPwPppppppk..",
  "..kpPPppppppppk.",
  "..kppppppppddpk.",
  "..kpppppppdddpk.",
  "...kppppdddddk..",
  "....kkddddddk...",
  "......kkkkk.....",
  "................",
];
const COL = { k: [34, 22, 46], w: [250, 246, 230], b: [160, 110, 70], p: [190, 60, 170], P: [240, 130, 220], d: [120, 30, 110] };

export function demoImage() {
  const cell = 9.4, off = 5, n = 16;
  const w = Math.round(n * cell + off * 2), h = w;
  const d = new Uint8ClampedArray(w * h * 4);
  let seed = 42;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) / 65536;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = Math.floor((x - off) / cell), cy = Math.floor((y - off) / cell);
    const ch = cx >= 0 && cy >= 0 && cx < n && cy < n ? ART[cy][cx] : ".";
    const bg = [236 - y * 0.25, 214 - y * 0.2, 180 - y * 0.1];
    const c = ch === "." ? bg : COL[ch];
    const i = (y * w + x) * 4, j = 10;
    d[i] = c[0] + (rnd() * 2 - 1) * j; d[i + 1] = c[1] + (rnd() * 2 - 1) * j; d[i + 2] = c[2] + (rnd() * 2 - 1) * j; d[i + 3] = 255;
  }
  // soften the cell edges like an AI image would
  const s = d.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) {
    const i = (y * w + x) * 4 + c;
    d[i] = (s[i] * 4 + s[i - 4] + s[i + 4] + s[i - w * 4] + s[i + w * 4]) / 8;
  }
  return { w, h, d };
}
