# Ignis27 Tools: roadmap

Free, open-source tools from Ignis27 Studios. Each one comes out of the studio's own game pipeline. Where possible a tool runs
entirely in the browser: no install, no upload, and files never leave your computer.

| # | Tool | Form | Comes from | Status |
|---|------|------|------------|--------|
| 1 | **Pixel Grid Cleaner** | Web app | Mythweaver AI-art importer (cut-out, palette-first downscale, despeckle, outline) | Built: v0.1 + offline build |
| 2 | **Credits Builder** | Web app (pick a folder) | the studio credits script + licence scanner | Built: v0.1 + offline build |
| 3 | **Walk Sheet Studio** | Web app | Sprite mirroring + walk-sheet tools (24×32 rows, 4 directions) | Built: v0.1 + offline build |
| 4 | **Planet Forge** | Web app | the studio site planet generator (3D value noise on the sphere, seamless textures) | Built: v0.1 + offline build |
| 5 | **Storefront Maker** | Web app | the itch storefront script (covers + preview sheets) | Built: v0.1 + offline build |
| 6 | **Star Map Kit** | Static-site generator (Python, stdlib) | the studio site star map | Built: v0.1 |
| 7 | **Moonclay** | Freeware web app | Not in this repo: Moonclay is free to use but closed source | Live as its own app (beta) |
| 8 | **Ignis Unity Kit** | Unity package (UPM) + web editor | In-game wiki, GameAudio, DevCapture flags, dialogue/quest codes | Built: v0.1 |
| 9 | **Real World Terminal** | Web app (works offline) | PixelHub's offline life tools | Built: v0.2 |
| 10 | **PixelHub public edition** | Windows download | PixelHub | Blocked: needs a build without 18+ titles or non-commercial packs |
| 11 | **Rainlight** | Web app (works offline) | the Odditorium café room, the ambience mixer and the hub lofi radio; sounds, music and views all generated so they can be shared | Built: v0.1 + offline build |
| 12 | **Doodle Desk** | Web app (works offline) | the Chapterhouse Sketch Studio | Built: v0.1 + offline build |

## Rules for every tool

- MIT licence. Third-party fonts and assets keep their own licences, listed in the tool's README.
- No telemetry and no network calls. Web tools work offline once loaded.
- Code is extracted from the studio's private repos, never copied whole: no hidden titles, personal names, machine names or paths. `tests/leak_scan.test.mjs` checks this before every release.
- Each web tool is a plain folder (`index.html` + ES modules), so the Ignis27 site can serve it at `/apps/<tool>/`.
- Pure logic lives in a DOM-free `core.js` with tests under `tests/` (`node --test`).

## 2. Credits Builder (built)

Pick a folder (or drop a zip). It reads every LICENSE, README and credits file, classifies each pack (CC0, CC BY, CC BY-SA, OFL,
"commercial OK", non-commercial, unknown), flags packs that need attribution or forbid commercial use, and writes:
a credits page (HTML + Markdown), an in-game credits text file, and a licence report (CSV) with the warnings first.

## 3. Walk Sheet Studio (built)

Load a sheet, set the frame size, see every direction animate side by side. Mirror right↔left rows (flagging asymmetric details),
reorder rows to a target engine's layout, re-slice, pad, and export a sheet + Unity/Godot import notes.

## 4. Planet Forge (built)

Seamless spinning pixel-planet textures: pick a kind (terran, ocean, desert, ice, lava, gas giant...), seed and palette; export
the equirectangular texture, a rotating sprite sheet, and a GIF. Different angle from existing planet generators: wrap-ready
textures for 3D spheres as well as 2D sprites. v0.1 also exports a height map and a separate cloud layer. Later: rings, moons.

## 5. Storefront Maker (built)

Turn a folder of sprites into itch.io page art: 630×500 cover, preview sheets (characters, world, items) and a contact sheet,
with title band and counts.

## 6. Star Map Kit (built)

The Ignis27 home page as a kit: a JSON file of worlds becomes a static site with the turning star map, world pages and a
credits page. Python stdlib only; planets are painted in the browser by Planet Forge's core, or from your own textures. Four
themes. Later: a theme of your own colours, and moons.

## 8. Ignis Unity Kit (built)

A clean Unity package written from the games' shared code, not copied from it: GameWiki (window built in code, JSON books,
pages from data tables, search, stars), GameAudio, LineCodes, DevArgs and DevCapture. EditMode tests run under both input
systems. The Wiki Book Editor writes the books, previews the window, and looks up line codes; its JavaScript rules are
tested against the same examples and the same saved book as the C#. Later: an options window, save slots, a tutorial
overlay.

## 9. Real World Terminal (built)

The hub's life tools, ported out of Unity into one web app with a desktop of its own: Today, Shopping (with a pantry, aisle
order per shop and suggestions from past lists), Recipes, Meals, Chores, Calendar, Timers and Focus, Notes, Calculator and
Settings, plus a Ctrl+K box for search and quick add. The rules were rewritten in JavaScript from the C# and are tested in
Node. Data stays in the browser, with backups that merge. v0.2 folds in five household prototypes as apps: Home (things
owned, upkeep, DIY, kits), Money (entries, budgets, bills, goals, CSV), Pets, Garden, and Tasks, Dinner, Links and Writing,
with their due dates on Today and in the Calendar and the desktop grouped into folders. Later: sharing a list between two
devices without an account, and a printable week planner.

## 11. Rainlight (built)

Rain Window and Night Tape were too alike as two tools, so they became one. The first café layout (a drawn window,
a chalkboard, a radio on a table) was too busy, so v0.2 follows Rainlight in the game launcher: a full-screen scene,
one dock, one glass panel at a time. The scene pictures are the launcher's, limited to packs licensed for use in an app,
and live only on the website (not in this MIT repo); the drawn views stand in without them. Next: the studio's own
painted scenes (a GPT brief for eight is written) so the set can grow and ship everywhere, and a view that
follows real local weather (opt-in).

## 12. Doodle Desk (built)

A small painting app built around strokes, not pixels: every stroke is a seeded action, so the timelapse replays exactly
what you drew. Pencil grain, pressure-shaped ink, wet marker and watercolour, flood fill that respects lines on every layer,
QuickShape, mirror. Later: a lasso to move things, and textured papers.

## 7, 10

See the table. Moonclay is freeware with private code, so it lives outside this open-source repo. PixelHub needs its
public edition first.
