# Ignis27 Tools

Free, open-source tools from [Ignis27 Studios](https://ignis27.itch.io), grown out of the art and build pipelines behind the
studio's own games. The web tools run entirely in your browser: nothing is uploaded, and they work offline once loaded.

| Tool | What it does |
|------|--------------|
| [Pixel Grid Cleaner](pixel-cleaner/) | Turns AI-made, upscaled or painted art into clean pixel-art sprites: finds the hidden pixel grid, removes the background, limits the palette, cleans stray pixels and adds an outline (skipped when the art already has one). Cell size and grid shift can be set by hand when the guess is off. Drop several images at once for a batch ZIP. |
| [Credits Builder](credits-builder/) | Point it at your asset folder (or zips): it reads every licence and readme, flags non-commercial, share-alike and unclear packs, shows the sentence behind each verdict, and writes a credits page, Markdown, in-game credits text and a CSV licence report, by creator or by type (art, sound, music, fonts). Packs without a licence file can be added by hand, and each pack takes a note. |
| [Walk Sheet Studio](walk-sheet/) | Load a character walk sheet and see every direction walk side by side. It guesses the frame size and reads which way each row faces from the art (the profiles, the face, what trails behind), flags any pair it can't tell apart with a one-click swap, lets you correct anything by hand, fills a missing left or right by mirroring (it warns when the front view has one-sided details a mirror would swap), reorders rows for your engine, enlarges or pads frames, and exports the sheet with frame JSON and Unity / Godot import notes. |
| [Planet Forge](planet-forge/) | Seamless planet textures and spinning pixel planets. Pick a kind (terran, ocean, jungle, desert, ice, cratered rock, lava, storm, toxic, crystal, gas giant), a seed and colours; export a wrap-ready equirectangular texture for 3D spheres, a height map, a cloud layer, a spinning sprite sheet with frame JSON and a normal map, and an animated GIF. Sprites can have rings and up to three moons. |
| [Storefront Maker](storefront/) | Turns a folder (or zip) of sprites into store page art for an asset pack: a cover at itch.io, social, square, wide or card size (click sprites to pin them to it; your own backdrop and logo), an animated GIF of the pack's animations, a preview sheet per sub-folder, a labelled contact sheet of everything, and a contents listing to paste. Animation sheets show their first frame. Five themes, four fonts. |
| [Star Map Kit](star-map-kit/) | A small Python script (no installs) that turns a JSON list of your games or projects into a static website whose home page is a turning star map: each world a seeded planet in a coloured sector, with a scan panel on hover, its own page, and a credits page. A World Editor in the browser fills in the JSON with forms and a planet preview, and the build lists every mistake at once. Four themes; works from disk, with scripts off, and with motion turned off. |
| [Ignis Unity Kit](unity-kit/) | A Unity package (2022.3+): an in-game wiki window with search fed by JSON books, code or your data tables; one-shot sounds and crossfading ambience loops; stable line codes for dialogue and objectives; and `--capture` screenshots of built players. Plus the Wiki Book Editor, a web app that writes the wiki books as a card catalogue with a live in-game preview, and looks up line codes. |
| [Real World Terminal](real-world-terminal/) | A small desktop of everyday tools in the browser: shopping lists that learn your categories and follow each shop's aisle order, a pantry, recipes that scale, a week meal planner whose shopping adds up, chore charts that take turns, a calendar with reminders and .ics import/export, kitchen timers and focus sessions, notes with checklists, a calculator and a Ctrl+K box that searches and quick-adds ("dentist tue 9:30", "tea 4 min"). Also a home register (warranties, upkeep, DIY, emergency kits), a money book (budgets, bills, goals, CSV), pet care logs, a garden planner worked from your frost dates, tasks, a dinner wheel, saved links and a writing tracker. Everything stays in your browser; backups merge. |
| [Rainlight](rainlight/) | A calm place to study or unwind: a full-screen scene (rainy cafés, meadows, woods, the sea, moonlit nights), nineteen sounds to mix, a lofi radio that writes its own songs, a focus timer and a to-do list, all behind one small dock. Sounds and music are generated live; the scene pictures come with the website copy. |
| [Doodle Desk](doodle-desk/) | A sketchbook on your desk: pencil, ink pen, marker, watercolour, eraser and fill, all pressure-sensitive with a pen. A shape stencil (draw or cut ten shapes), scissors that cut out any shape you draw round and let you move, turn, size, flip or copy it, layers, mirror drawing, QuickShape (hold at the end of a stroke to snap it to a clean line, ellipse or box), four papers and rulings, undo and redo, autosave, PNG export, and a timelapse of the drawing coming together, saved as a GIF. |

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

1. **Grid**: an edge-strength signal per column and per row is correlated against a comb with one tooth per grid line, for
   every cell size from 2 px up in 0.05 px steps and every offset. Pixels are square, so both axes are scored at the same
   size and the weaker one counts, and a sprite is at least 8 cells across, so its own outline can't pass for a grid. A
   blurry source scores low even at the right size; it is accepted when the cells are clearly flatter than cells shifted
   half a cell. Below that, the tool falls back to a fixed output width.
2. **Palette**: median cut (splitting the box with the most squared error at its mean), refined with k-means, over the
   middle of each cell only: on a blurry source the rim of a cell is a blend of its neighbours, not a real colour.
3. **Downscale**: each output pixel takes the most common palette colour in the middle of its source cell, never an
   average, so no muddy in-between colours appear. A cell is transparent unless enough of it is opaque.
4. **Background**: with a grid, the background comes off the clean cells: flood fill from the border through cells close
   to the border's commonest colour. Each cell is one crisp colour by then, so a dark outline on a dark background is not
   eaten along a blurred edge. A rim cell that is a blend of the background and a dark outline (a halo) goes too. The
   largest shape is kept, plus any shape at least 12% of its size. Without a grid, or on a source that is already cut
   out, a pixel-level flood fill follows soft gradients from the border instead.
5. **Tidy-up**: lone pixels take the colour most of their neighbours share; small stray islands are removed; the sprite is
   trimmed and given a one-pixel outline.

Exports: PNG at 1×–8×, the palette as `.gpl` (GIMP, Aseprite, Krita) or `.hex` (Lospec), and a ZIP for batches.

## Walk Sheet Studio: how it works

1. **Frame size**: guessed from evenly spaced transparent gutters between frames, else from common layouts (3×4, 4×4, 6×4,
   8×4, 9×4 ...) that divide the sheet exactly with walker-shaped frames. Offset and gaps can be set by hand.
2. **Rows**: the tool reads which way each row faces from the art. Side views are profiles, far from their own mirror
   image, while front and back views are nearly symmetric, so the most lopsided rows are the sides. Colours that show from
   the front and the side but not from behind (a face) mark the down row. In a profile the face sits in front and hair or
   a cape trails behind, which tells left from right. When a cue is weak or the cues disagree, the tool says which pair
   to check, and one click swaps it. The output follows a row order (RPG Maker style, LPC, and others); a missing left or
   right is the opposite row flipped.
3. **Mirror check**: a side view is a profile, so it is never symmetric. The tool checks the *front and back* views instead,
   taking each row's most symmetric frame (the standing pose, so a lifted leg mid-step doesn't count). If that frame is
   still one-sided, the character carries something on one side and the mirrored row will show it on the wrong side.
4. **Output**: frames can be enlarged (the sprite keeps its feet on the bottom line) and padded. Exports a PNG, a
   TexturePacker-style JSON (frame rectangles plus `walk_<direction>` animations) and import notes for Unity and Godot.

## Planet Forge: how it works

1. **Surface**: 3D value noise (a few octaves of fractal noise) is sampled on the surface of a sphere, then unwrapped to an
   equirectangular texture twice as wide as it is tall. Because the noise lives on the sphere rather than on the flat image,
   the texture wraps left/right with no seam and the poles don't smear. Each kind turns the height field into colour its own
   way: sea level and land ramps, sand dunes, ice cracks, craters measured as angles on the sphere, glowing lava cracks,
   warped bands and storm spots.
2. **Same seed, same planet**: everything comes from the seed, so a planet can be made again from its settings file. Height
   ranges are measured on a fixed coarse grid, so a 2048-wide export matches the 512-wide preview.
3. **Pixel look**: "colour steps" snap each colour ramp to a few flat bands; the sprite's light is cut into bands too, with
   optional 4×4 ordered dithering at the edges. Texels are sampled, never blended.
4. **Sprite**: each frame draws the textured sphere with a tilted spin axis, a light direction, a night-side level and an
   atmosphere rim. Frames cover exactly one turn, so the sheet and the GIF loop.
5. **GIF**: written in the browser (LZW, one shared palette). If the frames use more than 256 colours they are reduced by
   median cut. GIF has no soft transparency, so pixels under half alpha drop out.

## Storefront Maker: how it works

1. **Groups**: one group per folder below the folder everything shares (`Pack/Sprites/Characters/...` becomes
   "Characters"). Folders that only say how the files were exported (`png/`, `96px/`) are skipped when naming groups, and a pack that
   ships every sprite in several sizes (`32px/`, `64px/`, `96px/`) is shown once, at its smallest. Groups can be renamed, left out, or chosen for the cover (up to four rows).
2. **First frames**: an image counts as an animation sheet only on clear evidence: evenly spaced empty gutters (three or
   more frames, or gutters both ways), rows found inside the first column when rows touch elsewhere, or a strip of
   square frames that each stay clear of their sides, or a packed sheet whose cut lines never cross a sprite and whose
   first frames share a silhouette. Otherwise it is shown whole. Each image is trimmed to its solid pixels.
   A frame size can be set per group when the guess misses.
3. **Layout**: pixel art is enlarged by whole numbers only (crisp pixels); big pictures are scaled down smoothly. The
   cover spreads each row's sprites evenly through the group at the biggest scale that still fits five across, in
   more than one line when the row is tall (square and wide covers). Groups of one or two pictures start off the cover. Preview
   sheets use one cell size per group; the contact sheet splits into pages.
4. **Words**: the subtitle comes from the counts and the pixel grid most frames share ("Game Asset Pack | 515 sprites |
   16 px grid"). The listing gives counts, image sizes and animated sheets per group, and the file list for packs up to 400 files.

## Looks

The tools share one skeleton (`shared/tool.css`): layout, controls and buttons, all drawn from CSS variables. Each tool
sets its own theme at the top of its stylesheet: Workbench (Pixel Grid Cleaner), Ledger (Credits Builder), Dungeon (Walk
Sheet Studio), Deep space (Planet Forge) and Market stall (Storefront Maker).

## Licence

Code: MIT (see [LICENSE](LICENSE)). The Orbitron font in `shared/fonts` is by Matt McInerney and The League of Moveable Type,
under the SIL Open Font License 1.1 (`shared/fonts/OFL-Orbitron.txt`). Not Jam Serif in `shared/fonts` is by Not Jam, released as CC0 (public domain).
