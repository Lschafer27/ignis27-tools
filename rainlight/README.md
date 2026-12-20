# Rainlight

A calm place to study or unwind. A scene fills the screen: rainy cafés, meadows, woods, the sea, moonlit nights. A small
dock at the bottom opens one panel at a time:

- **Scenes**: pick what you look at. Moving scenes loop slowly; the Corner Café follows your clock (day, dusk, night).
  Add rain on the glass (light or heavy) to any scene. **Still** stops all motion, and nothing ever flashes.
  Picking a scene sets sounds to match, unless you tick **Keep my sounds**.
- **Sounds**: nineteen sounds in four groups (Rain, Café, Cosy, Outside), each with a slider. **Playing** lists what's on,
  **Blends** has ready-made mixes and the ones you save. **Pause sounds** stops them without stopping the radio.
- **Radio**: lofi that writes itself. Every tape number is one song (chords, bass, a melody on kalimba, flute or keys,
  swung drums) played through a tape with wobble, warmth and hiss. Keep tapes on your shelf with ♥.
- **Focus**: a timer (25/5, 50/10, 15/3 or 90/15) with a long break every fourth round, a soft bell, and a dot for every
  session today. While it runs, the time shows in the dock.
- **To do**: tonight's list.

The controls fade after a few seconds without the mouse; **H** hides them at once. The top bar has a sleep timer that
fades everything out, a link that reopens the same scene, sounds and tape, and full screen.

Keys: **Space** plays or pauses the radio, **←** back to the start of the tape, **→** a new tape, **F** full screen,
**H** hide the controls, **Esc** closes a panel.

Every sound and song is generated in the browser: there are no recordings. Your settings, tapes and list stay in this
browser (localStorage).

## The pictures

The scene pictures are the same ones as in Rainlight in the studio's game launcher, limited to packs whose licences
allow use in an app (credited in the app's ⓘ panel). Those licences don't allow handing the files on, so they are **not
in this repo** and not under its MIT licence: the website adds them as `scenes/` (pictures, cards, loops and a
`manifest.json`), built by the site's `tools/rainlight_scenes.py`. Without them (this repo on its own, or the offline
copy) Rainlight shows its drawn views instead (`views.js`), which need no files at all.

The **Cosy Rooms** (bookshop café, attic study, train window, two libraries, tea house, lighthouse, rooftop greenhouse,
snowy cabin) are different: they were made for Rainlight itself (AI-generated, then chosen and prepared by hand), so they live in `own/` in this repo, under its
licence, and every copy shows them, the offline one included.

## Files

- `scenes.js`: the scene list (no DOM; `tests/rainlight-scenes.test.mjs`).
- `ambience.js`: the sound recipes, loop rendering, the sounds and blends (no DOM; `tests/rainlight-ambience.test.mjs`).
- `music.js`: the composer (no DOM; `tests/rainlight-music.test.mjs`).
- `mixer.js` and `deck.js`: Web Audio playback of the sounds and the tapes, sharing one AudioContext.
- `glass.js`: rain on the glass. `views.js`: the drawn views. `app.js` and `room.css`: the room.

Rainlight grew out of two earlier tools, Rain Window (the sounds) and Night Tape (the radio).
