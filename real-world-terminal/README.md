# Real World Terminal

A small desktop of everyday tools that runs in your browser. Open apps from the desktop icons and folders (Kitchen,
Household, Plans, Tools) or the **Terminal** menu; windows can be moved, resized, minimised to the taskbar and maximised
(double-click a title bar). Every window has a **?** button that explains it. The first visit opens a made-up sample
household so every app has something in it; **Start my own desk** on Today clears it.

| App | What it does |
|-----|--------------|
| Today | What's on today and tomorrow, everything due from the other apps (bills, upkeep, pet care, warranties, sowings, tasks), chores due, today's meals, lists still to get, running timers, focus sessions and pinned notes. |
| Shopping | Lists grouped by category, in the walking order you set for each shop. Suggestions and categories come from your own past lists. Templates for lists you reuse. A pantry: staples you mark as run out go on a list in one click, and ticking a bought item restocks it. CSV, Markdown and printable lists (blank boxes too). |
| Recipes | Ingredients kept as written; change the servings and every amount scales ("1 1/2 cups" x2 = "3 cups"). Tick ingredients and send them to a list. Steps that mention minutes get a timer button. Markdown and print. |
| Meals | Recipes on a week. One button puts the whole week's shopping on a list with amounts combined (2 onions + 1 onion, chopped = 3 onions), skipping what the pantry has; running it again updates its own lines instead of doubling them. |
| Chores | People with colours, chores on chosen days, every week or every few weeks, for one person or taking turns. Click to tick; the streak counts days where everything due was done. Print a blank chart for the fridge. |
| Calendar | Month and agenda views. Events can be all day or timed, span several days, repeat daily, weekly, monthly or yearly (the 31st skips short months), have a colour and a reminder. Import and export `.ics`. |
| Timers | Kitchen timers that survive a reload, with repeat and snooze. Focus sessions with short and long breaks, a day streak and the last week's minutes. |
| Notes | `[ ] milk` is a checklist line you can tick in Read view; `# heading`, `**bold**`, `_italic_`. Unticked items (or bullets) go to a shopping list. |
| Home | Things you own by room, with price, date bought, warranty end ("ends soon" 60 days ahead) and where the manual is. Upkeep every N days, weeks or months with last done, next due and history. A DIY log with costs and materials. Emergency and first-aid kits with quantities and use-by dates; what's short or out of date goes onto a shopping list in one click. |
| Money | Spending and income you type in, by category, with monthly totals. Budgets per category with progress. Recurring bills (shown in the Calendar) that log themselves when paid. Savings goals. A six-month chart and a category breakdown, both readable by pointer or keyboard and as tables. CSV export and import. All sums in whole cents. |
| Pets | Profiles with a photo, feeding schedules with fed-today ticks and two weeks of history, habitat readings against targets you set, a weight log with a chart, vet visits, medications, vaccinations and repeating reminders. A printable pet-sitter sheet. |
| Garden | Beds drawn to size with each plant's spacing; crowding, edge and same-family-as-last-season warnings in words. A sow, plant-out and harvest timeline worked from your own frost dates, seed packets with seeds left, successions, a dated journal with harvest totals and CSV, seasons, feet or metres, and a printable plan. |
| Tasks | One-off and repeating to-dos with due dates; a repeating task moves to its next date when ticked. |
| Dinner | A calm wheel of meal ideas (plus your recipes) that avoids the last few picks. It turns once, smoothly, and not at all when motion is off or your system asks for reduced motion. |
| Links | Your own saved web links in groups. They open only when clicked; nothing is fetched or checked. |
| Writing | Daily word counts against a goal, a streak and a 14-day chart, projects with targets, and a submissions tracker (sent, accepted, declined, withdrawn). |
| Calculator | `+ − × ÷ ^`, brackets and `1e3`, with a tape of answers to reuse. `10%` is 0.1 and `50 + 10%` is 55; `7 % 3` is the remainder. |
| Settings | Wallpaper, alarm sound and volume, browser notifications, motion, backups. |

**Ctrl+K** (or the Run box on the taskbar) searches everything and understands quick adds: `buy milk 2l` or `+eggs`,
`dentist tue 9:30`, `call mum at 8pm`, `party on 3 jan`, `tea 4 min`, `timer 10 pasta`, `note: ring the plumber`.
It also understands repeats and reminders: `gym every mon and thu 7am`, `bins every tuesday`, `water plants daily`,
`remind me to call the bank friday at 2`, `rent on the 1st monthly`, `stretch in 10 min`. Dates like `3/1` follow
your browser's order (day first or month first). The newer apps add `todo: fix the gate`, `spent 12.50 on lunch`,
`earned 200 from tutoring` and `wrote 500 words`; search finds pets, things you own, bills, sowings, tasks and links too.

## Your data

Everything is kept in this browser's local storage, on this computer. Nothing is uploaded and there are no accounts.
**Settings > Save a backup** downloads one JSON file; **Load a backup** merges it in (records on both sides keep the newer
copy, every chore tick is kept, nothing only one side has is lost), or you can replace everything with it. Timers and
reminders ring only while the page is open somewhere.

Backups are format 2 since v0.2. A format 1 backup still loads: the newer apps simply start empty. Pets and the garden
merge as a whole (the newer saved copy wins, and real data always beats the sample). If a saved section can't be read,
it is set aside, not deleted, and that app offers it as a download.

## Limits

- Money adds up what you type in. It doesn't connect to a bank, and it isn't financial advice.
- Pets ships no care data: every target range, food, dose and schedule is one you typed. It gives no veterinary or
  species-care advice; ask your vet.
- Garden dates are sums from your own frost dates and each packet's days; nothing here predicts weather. The starter
  packets are typical US values (check your seed packet): spacing and days to maturity come from Colorado State University
  Extension's *Vegetable Planting Guide* (https://extension.colostate.edu/resource/vegetable-planting-guide/, reviewed
  September 2024), and kale from University of Missouri Extension guide G6201 (https://extension.missouri.edu/publications/g6201);
  all re-checked 2026-12-24 (`tests/reference/extension_planting_2026-12-24.json`). Tomato and pepper days indoors (6 and
  8 weeks) sit in CSU's age-of-transplant ranges; days of picking and seed counts are round placeholders, not sourced.
- Season & frost can fill in a NOAA station's median last-spring and first-autumn 32 °F freeze dates: NOAA NCEI U.S. Climate
  Normals 1991-2020, annual/seasonal product, one main station per state plus DC (`garden-frost.js`, public domain; raw NCEI
  reply in `tests/reference/ncei_freeze_normals_2026-12-24.json`). Median means half of years have a later spring freeze.
  Phoenix, Orlando and Honolulu are left out (no ordinary freeze season). The app has no pest or pesticide guidance; if
  any is added, cite NPIC fact sheets (https://npic.orst.edu/npicfact.htm) and do not turn them into advice.
- Links are only stored; the page never visits them.

## Files

- `core.js`: every rule (dates, recipe maths, lists, pantry, meal shopping, chores, calendar and `.ics`, timers and focus,
  notes, the calculator, quick add, search, exports, backups and merging). No DOM; tested by
  `tests/real-world-terminal.test.mjs`.
- `home.js`, `money.js`, `pets.js` (+ `recur.js`), `garden.js` (+ `units.js`), `house.js` (tasks, dinner, links, writing),
  `days.js`, `feeds.js` (what every app has due, for Today and the Calendar) and `charts.js` (chart geometry): the rules of
  the newer apps, no DOM. Tested by `tests/rwt-household.test.mjs`, `tests/rwt-pets.test.mjs` and `tests/rwt-garden.test.mjs`.
  `pets-sample.js` and `garden-sample.js` hold the made-up examples and the starter packets.
- `app.js`: the desktop, folders, windows, taskbar and the first ten apps; `win-*.js` draw the newer ones.
- `desk.css`: the look. The wallpapers are drawn in CSS, and the icons are 12x12 pixel art drawn as SVG in `app.js`.

It grew out of the life tools inside the studio's game launcher, rewritten for the web. MIT licence.
