# Ignis27 Tools

Free, open-source tools from [Ignis27 Studios](https://ignis27.itch.io), grown out of the art and build pipelines behind the
studio's own games. The web tools run entirely in your browser: nothing is uploaded, and they work offline once loaded.

| Tool | What it does |
|------|--------------|
| [Pixel Grid Cleaner](pixel-cleaner/) | Turns AI-made, upscaled or painted art into clean pixel-art sprites: finds the hidden pixel grid, removes the background, limits the palette, cleans stray pixels and adds an outline. Batch mode exports a ZIP. |
| [Credits Builder](credits-builder/) | Point it at your asset folder (or zips): it reads every licence and readme, flags non-commercial, share-alike and unclear packs, shows the sentence behind each verdict, and writes a credits page, Markdown, in-game credits text and a CSV licence report. |
| [Walk Sheet Studio](walk-sheet/) | Load a character walk sheet and see every direction walk side by side. Mark which row faces which way, fill a missing left or right by mirroring (it warns when the front view has one-sided details a mirror would swap), reorder rows for your engine, enlarge or pad frames, and export the sheet with frame JSON and Unity / Godot import notes. |

More are on the way: see [ROADMAP.md](ROADMAP.md).

## Run locally

No build step and no dependencies. Serve the folder with any static server and open a tool:

```sh
python -m http.server 8000     # then open http://localhost:8000/pixel-cleaner/
```

(Opening `index.html` straight from disk won't work: browsers block ES modules on `file://`.)

## Offline single-file builds

Each tool can be packed into one self-contained HTML file (scripts, styles and font inlined) that works offline,
even opened straight from disk:

```sh
node build/offline.mjs pixel-cleaner dist/pixel-cleaner.html
```

The same file, zipped as `index.html`, is what an itch.io HTML5 upload needs.

## Tests

Pure logic lives in each tool's `core.js`, with no DOM, so it runs under Node 20+:

```sh
npm test        # node --test: tool tests + a scan for private names and paths
```

## Pixel Grid Cleaner: how it works

1. **Background**: flood fill from the image border. A pixel joins the background when it is close to the neighbour it was
   reached from (so soft gradients are followed) and not too far from the border colour. The largest shape is kept, plus any
   shape at least 12% of its size.
2. **Grid**: an edge-strength signal per column and per row is correlated against a comb with one tooth per grid line, for
   every cell size from 2 to 64 px in 0.05 px steps and every offset. The best match wins; below a calibrated threshold the
   tool falls back to a fixed output width.
3. **Palette**: median cut (splitting the box with the most squared error at its mean), refined with k-means.
4. **Downscale**: each output pixel takes the most common palette colour in its source cell, never an average, so no muddy
   in-between colours appear. A cell is transparent unless enough of it is opaque.
5. **Tidy-up**: lone pixels take the colour most of their neighbours share; small stray islands are removed; the sprite is
   trimmed and given a one-pixel outline.

Exports: PNG at 1×–8×, the palette as `.gpl` (GIMP, Aseprite, Krita) or `.hex` (Lospec), and a ZIP for batches.

## Walk Sheet Studio: how it works

1. **Frame size**: guessed from evenly spaced transparent gutters between frames, else from common layouts (3×4, 4×4, 6×4,
   8×4, 9×4 ...) that divide the sheet exactly with walker-shaped frames. Offset and gaps can be set by hand.
2. **Rows**: you say which way each row faces. The output follows a row order (RPG Maker style, LPC, and others); a missing
   left or right is the opposite row flipped.
3. **Mirror check**: a side view is a profile, so it is never symmetric. The tool checks the *front and back* views instead,
   taking each row's most symmetric frame (the standing pose, so a lifted leg mid-step doesn't count). If that frame is
   still one-sided, the character carries something on one side and the mirrored row will show it on the wrong side.
4. **Output**: frames can be enlarged (the sprite keeps its feet on the bottom line) and padded. Exports a PNG, a
   TexturePacker-style JSON (frame rectangles plus `walk_<direction>` animations) and import notes for Unity and Godot.

## Licence

Code: MIT (see [LICENSE](LICENSE)). The Orbitron font in `shared/fonts` is by Matt McInerney and The League of Moveable Type,
under the SIL Open Font License 1.1 (`shared/fonts/OFL-Orbitron.txt`).
