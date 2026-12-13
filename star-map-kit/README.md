# Star Map Kit

Turn a list of your games, projects or stories into a small website whose home page is a turning star map. Each world is a
made-up planet, grouped with others into coloured sectors, and gets its own page. Hover a planet to scan it; click to land.

- **One Python file, no installs.** Python 3.8 or newer, standard library only.
- **Plain static output.** HTML, one CSS file and one script, all with relative links. Upload the folder anywhere (itch.io,
  GitHub Pages, Neocities, your own host), or open `index.html` straight from disk.
- **No images needed.** Planets are painted in the visitor's browser from each world's kind and seed, using
  [Planet Forge](https://github.com/Lschafer27/ignis27-tools/tree/main/planet-forge). If you have a texture of your own, you can use it instead.
- **Works without scripts.** Every world is also listed as a card below the map, so the site still works with scripts off,
  on phones and for screen readers.
- **Motion is slow and can be turned off.** The map turns once every few minutes. A "Motion" button stops the turning and
  the twinkling, and the site starts still for anyone whose system asks for reduced motion.

## Getting Python

You need Python 3.8 or newer. Check with `python --version` (on Windows, `py --version`).

- **Windows**: install it from [python.org](https://www.python.org/downloads/) or the Microsoft Store. Then type `py`
  where this page says `python`.
- **macOS**: install it from python.org, or run `python3` where this page says `python`.
- **Linux**: it is almost always there already as `python3`.

Download this folder (or the kit's zip), open a terminal in it, and run the commands below.

## Quick start

```sh
python starmap.py edit my-site/worlds.json   # opens the World Editor in your browser
python starmap.py build my-site/worlds.json  # writes my-site/site/
python starmap.py serve my-site/site         # preview at http://localhost:8000
```

Other commands: `new my-site` writes an example `worlds.json` to start from, and `themes` lists the themes.

## The World Editor

`python starmap.py edit [worlds.json]` opens a page in your browser where you fill in forms instead of writing JSON:
sectors and worlds in a list on the left, the selected world's details on the right, and a live preview of its planet as
you change the kind and seed. A list of checks updates as you type and names anything the build would stop on. **Save**
writes `worlds.json`; **Build** saves and builds the site, then opens it. If the file doesn't exist yet, the editor starts
from the example. The editor only answers on your own computer (`127.0.0.1`); `--port` picks the port and `--no-browser`
skips opening the page.

The same editor runs without Python on the kit's web page: there it opens and downloads `worlds.json` files instead of
saving them, and keeps your work in the browser between visits.

`build` writes to `site/` next to your `worlds.json`, or to the folder you give with `-o`. It only ever replaces a folder
it made itself: it refuses to write into a folder that has other files in it.

## worlds.json

```json
{
  "site": {
    "title": "Lantern Bay Games",
    "tagline": "Small worlds, made by hand",
    "intro": "Every planet is one of our games. Hover a world to scan it, click to land.",
    "theme": "dusk",
    "links": [{ "label": "itch.io", "url": "https://example.itch.io" }],
    "credits": [{ "who": "Orbitron font", "what": "Matt McInerney", "licence": "SIL Open Font License 1.1" }]
  },
  "sectors": [
    { "id": "story", "name": "Story", "color": "#b48cff" },
    { "id": "cosy", "name": "Cosy" }
  ],
  "worlds": [
    {
      "title": "Brassmoor",
      "sector": "story",
      "tagline": "A clockwork town forgets its maker.",
      "description": "First paragraph.\n\nSecond paragraph.",
      "features": ["Hand-drawn town", "Two endings"],
      "status": "Out now",
      "size": "large",
      "planet": { "kind": "desert", "seed": "brassmoor" },
      "image": "shots/brassmoor.png",
      "links": [{ "label": "Play on itch.io", "url": "https://example.itch.io/brassmoor" }]
    }
  ]
}
```

Only `worlds`, with a `title` for each world, is required. Everything else has a sensible default.

### site

| Field | What it does |
|-------|--------------|
| `title`, `tagline` | The big title over the map and the line under it. |
| `kicker` | The small line above the title (default "Star map"; `""` hides it). |
| `intro` | A sentence under the map, also used as the page description for search engines. |
| `theme` | `nebula`, `ember`, `aurora` or `dusk`. |
| `turn_minutes` | How long one full turn of the map takes (default 6). |
| `links` | Extra links in the top bar. |
| `credits` | If given, adds a Credits page. Each entry has `who`, `what`, `licence` and an optional `url`. |
| `footer` | A line of text in the footer. |

### sectors

Each sector has an `id`, a `name` and a `color` (like `#6fd3ff`; one is picked for you if you leave it out). Worlds in the
same sector sit together on the map and are joined by faint threads. Leave `sectors` out and everything goes in one sector.

### worlds

| Field | What it does |
|-------|--------------|
| `title` | Required. |
| `id` | The page address (`worlds/<id>/`). Made from the title if left out. |
| `sector` | Which sector it belongs to (default: the first). |
| `tagline`, `description` | A short line, and longer text. A blank line in the description starts a new paragraph. |
| `features` | Short labels. They float around the planet as satellites when you hover it, and are listed on its page. |
| `status` | A small tag, such as "Out now" or "In development". |
| `size` | `small`, `medium` (default), `large`, or a size in pixels from 40 to 110. |
| `cluster` + `members` | `"cluster": true` makes a ringed giant for a collection; `members` lists what is inside it. |
| `planet` | `kind` (terran, ocean, jungle, desert, ice, rock, lava, storm, toxic, crystal, gas), `seed` (any text), and `steps` (0 for smooth colour, or 3 to 12 for chunky bands). The same kind and seed always give the same planet. |
| `texture` | Your own planet surface instead: a wide image (2:1 works best) that wraps around the sphere. |
| `image` | A screenshot or cover, shown in the scan panel and on the world's page. |
| `links` | Buttons on the world's page. The first one stands out. |

Image paths are relative to `worlds.json`. Images are copied into the site's `media/` folder. Web addresses (`https://...`)
are left as they are.

If something is wrong, `build` lists everything it found at once, saying what and where, for example: `World
"Brassmoor": planet kind "cheese" is not one of terran, ocean, ...`. It guesses at typos (`"titel"`: did you mean
`"title"`?), checks link addresses, and checks that every image exists before it starts writing.

## What you get

```
site/
  index.html              the star map, then every world as a card, by sector
  worlds/<id>/index.html  one page per world, with previous / next links inside its sector
  credits/index.html      if site.credits is set
  assets/                 map.css, starmap.js, the Orbitron font and its licence
  media/                  your images, if any
```

## Licences

The kit is MIT, like the rest of this repository. The Orbitron font (`assets/fonts`) is by Matt McInerney under the SIL
Open Font License 1.1; its licence file is copied into every site. `assets/planet.js` is Planet Forge's `core.js`, kept
identical to it (the tests check this).
