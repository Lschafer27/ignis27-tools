# Real World Terminal

A small desktop of everyday tools that runs in your browser. Open apps from the desktop icons or the **Terminal** menu;
windows can be moved, resized, minimised to the taskbar and maximised (double-click a title bar). Every window has a **?**
button that explains it.

| App | What it does |
|-----|--------------|
| Today | What's on today and tomorrow, chores due, today's meals, lists still to get, running timers, focus sessions and pinned notes. |
| Shopping | Lists grouped by category, in the walking order you set for each shop. Suggestions and categories come from your own past lists. Templates for lists you reuse. A pantry: staples you mark as run out go on a list in one click, and ticking a bought item restocks it. CSV, Markdown and printable lists (blank boxes too). |
| Recipes | Ingredients kept as written; change the servings and every amount scales ("1 1/2 cups" x2 = "3 cups"). Tick ingredients and send them to a list. Steps that mention minutes get a timer button. Markdown and print. |
| Meals | Recipes on a week. One button puts the whole week's shopping on a list with amounts combined (2 onions + 1 onion, chopped = 3 onions), skipping what the pantry has; running it again updates its own lines instead of doubling them. |
| Chores | People with colours, chores on chosen days, every week or every few weeks, for one person or taking turns. Click to tick; the streak counts days where everything due was done. Print a blank chart for the fridge. |
| Calendar | Month and agenda views. Events can be all day or timed, span several days, repeat daily, weekly, monthly or yearly (the 31st skips short months), have a colour and a reminder. Import and export `.ics`. |
| Timers | Kitchen timers that survive a reload, with repeat and snooze. Focus sessions with short and long breaks, a day streak and the last week's minutes. |
| Notes | `[ ] milk` is a checklist line you can tick in Read view; `# heading`, `**bold**`, `_italic_`. Unticked items (or bullets) go to a shopping list. |
| Calculator | `+ − × ÷ ^`, brackets and `1e3`, with a tape of answers to reuse. `10%` is 0.1 and `50 + 10%` is 55; `7 % 3` is the remainder. |
| Settings | Wallpaper, alarm sound and volume, browser notifications, motion, backups. |

**Ctrl+K** (or the Run box on the taskbar) searches everything and understands quick adds: `buy milk 2l` or `+eggs`,
`dentist tue 9:30`, `call mum at 8pm`, `party on 3 jan`, `tea 4 min`, `timer 10 pasta`, `note: ring the plumber`.
It also understands repeats and reminders: `gym every mon and thu 7am`, `bins every tuesday`, `water plants daily`,
`remind me to call the bank friday at 2`, `rent on the 1st monthly`, `stretch in 10 min`. Dates like `3/1` follow
your browser's order (day first or month first).

## Your data

Everything is kept in this browser's local storage, on this computer. Nothing is uploaded and there are no accounts.
**Settings > Save a backup** downloads one JSON file; **Load a backup** merges it in (records on both sides keep the newer
copy, every chore tick is kept, nothing only one side has is lost), or you can replace everything with it. Timers and
reminders ring only while the page is open somewhere.

## Files

- `core.js`: every rule (dates, recipe maths, lists, pantry, meal shopping, chores, calendar and `.ics`, timers and focus,
  notes, the calculator, quick add, search, exports, backups and merging). No DOM; tested by
  `tests/real-world-terminal.test.mjs`.
- `app.js`: the desktop, windows, taskbar and the ten apps.
- `desk.css`: the look. The wallpapers are drawn in CSS, and the icons are 12x12 pixel art drawn as SVG in `app.js`.

It grew out of the life tools inside the studio's game launcher, rewritten for the web. MIT licence.
