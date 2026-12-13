# Ignis Unity Kit

Small, dependable pieces from the Ignis27 Studios games, for Unity 2022.3 or newer. Everything is built in code: no
prefabs, no scenes, nothing to drag into the Inspector.

| Piece | What it does |
|-------|--------------|
| `GameWiki` | An in-game wiki window: categories, search, pages with icons and "see also" links, stars, back and forward. Fill it from a JSON book, from code, or straight from your game's data tables. |
| `GameAudio` | One-shot sounds by name, and three looping channels that crossfade (ambience, room, alarm). Volumes follow two sliders saved on the player's computer. |
| `LineCodes` | A short, stable code for every dialogue line and objective, shown small before the text, so playtesters can point at an exact line. |
| `DevArgs`, `DevCapture` | Command-line flags for built players, and `--capture shot.png` to screenshot a build without anyone clicking. |

## Install

In Unity: **Window > Package Manager > + > Add package from git URL**, then paste:

```
https://github.com/Lschafer27/ignis27-tools.git?path=/unity-kit/package
```

Or download the ZIP from the Ignis27 Studios site, unzip it anywhere, and use **Add package from disk** on its `package.json`.

It works with the old Input Manager, the Input System package, or both.

## GameWiki

```csharp
using Ignis27.UnityKit;

GameWiki.About = "Grow a garden on a floating island.";                // first page of How to play
GameWiki.AddControl("Moving", "WASD", "Walk");                         // Controls pages, one per group
GameWiki.Add("Creatures", "Mossback", "Slow, friendly, loves rain.", "Icons/mossback", "rain", "pond");
GameWiki.AddTables(typeof(Recipes));                                   // every public static readonly table becomes pages
GameWiki.AddSource(() => Bestiary.Seen.Select(c => new WikiEntry("Seen", c.Name, c.Notes)));   // asked each time it opens

GameWiki.Toggle();               // open or close (bind it to F1, a Help button...)
GameWiki.Open("rain");           // open on a search
GameWiki.Lookup(button.text);    // open the page that best matches some on-screen text
```

**Books.** A book is a JSON file at `Assets/Resources/Wiki/<name>.json` (default name `wiki`; set `GameWiki.Book` to
use another). Write one by hand or with the free [Wiki Book Editor](https://github.com/Lschafer27/ignis27-tools/tree/main/unity-kit),
which also shows a preview of this window:

```json
{
  "title": "Field Guide",
  "intro": "Everything on the island",
  "order": ["Creatures", "Places"],
  "entries": [
    { "category": "Creatures", "title": "Mossback", "body": "Slow, friendly, loves <b>rain</b>.", "icon": "Icons/mossback", "tags": ["pond"], "see": ["Pond"] }
  ]
}
```

**Where pages come from**, in order: How to play and Controls, then pages added in code, then the book, then sources. A
page with the same category and title as an earlier one is skipped, so code can override a book page.

**Data tables.** `AddTables` reads public static read-only arrays and lists. A table becomes a category named after the
field (rename with `GameWiki.CategoryNames["Dests"] = "Destinations"`). A row becomes a page when it has a name
(`name`, `title`, `label`...) and a description (`description`, `blurb`, `tip`...); tuples work too. A table of bare
names becomes one page in "Lists".

**Search** needs every word to match. Title matches rank first, then tags and category, then the text.

**Look and events.** Change `GameWiki.Theme` (colours, font, size, sorting order) before opening. `Opened` and
`Closed` are raised so you can pause the game, and `PageShown` for a page-turn sound. If your game has a wiki of its own,
set `GameWiki.OwnWiki` and every call opens yours instead.

**Audit a build.** `--dev-wiki-dump pages.tsv` writes every page (category, title, length, icon) a few seconds after
start-up (`--dev-wiki-dump-delay 8` to wait longer).

## GameAudio

```csharp
GameAudio.Root = "Audio";                  // clips load by name from Resources/Audio/
GameAudio.Play("door_open");               // one-shot
GameAudio.PlayOne("step", 4);              // step_0..step_3 at random, with a little pitch spread
GameAudio.Loop(0, "forest_day", 0.6f);     // crossfades from whatever was on channel 0
GameAudio.Loop(0, null, 0);                // fade it out
GameVolume.Sfx = 0.5f;                     // your options screen; saved in PlayerPrefs
```

A clip that doesn't exist yet logs one warning and is otherwise silent, so you can name sounds before the files exist.
`GameAudio.Register(name, clip)` hands over a clip from anywhere else.

## LineCodes

```csharp
label.text = LineCodes.TagText("TAV", line) + line;    // "TAV-2EF55  Hello there."
LineCodes.Line("harbour_night", 3)                     // "harbour-night-L3", for scene-based scripts
LineCodes.Enabled = false;                             // hide them all (a release build, an options toggle)
```

A fingerprint code comes from the line's own text (FNV-1a over UTF-8), so it never changes unless the text does. The
Wiki Book Editor's **Line codes** tab makes the same codes from a pasted script, so you can find a line without the game.

## DevCapture

```
MyGame.exe --capture shots/title.png --capture-delay 6 --capture-hide-buttons
```

Waits, saves a screenshot, and quits. `--capture-hide-buttons` switches off every uGUI button first, for clean store or
website art. `DevCapture.Active` tells your game a capture run is happening (skip the intro, for example). Nothing
happens without `--capture`, and never in the editor. `DevArgs.Has / Value / Float / Int` read your own flags.

## Sample and tests

**Samples > Wiki and sound demo** in the Package Manager imports one script: put it on a GameObject and press Play, then
F1. The EditMode tests run from the Test Runner once the package is listed under `"testables"` in your project's
`Packages/manifest.json`.

MIT licence. From [Ignis27 Studios](https://ignis27.itch.io).
