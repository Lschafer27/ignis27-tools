# Rainlight

A little café in your browser. Sit by the window, pick what's outside, set the sounds on the menu board, put a tape in
the radio, and get some work done.

- **The window**: eight views painted in code (Rainy Street, Neon Canal, Pine Woods, Sea Shore, Meadow Hill, Snowy
  Cabin, Mountain Lake, Rooftops), at your own time of day or pinned to morning, day, dusk or night. The sounds show
  outside too: rain on the glass, clouds lit by distant thunder, trees in the wind, fireflies with the crickets, birds
  at dawn, the café cat. **Still window** stops all motion (it is slow anyway; nothing flashes).
- **The menu board**: nineteen sounds in four groups (Rain, Café, Cosy, Outside), a slider each; click a name to turn it
  on or off. **Specials** set the sounds with a view and time to match; **Keep** puts your own blend on the board.
  **Hush** quiets the sounds without stopping the radio.
- **The radio**: lofi that writes itself. Every tape number is one song (chords, bass, a melody on kalimba, flute or
  keys, swung drums) played through a tape with wobble, warmth and hiss. Keep tapes on your shelf with ♥.
- **The cup**: a focus timer (15 to 50 minutes) with breaks, a soft bell, and a bean for every session today.
- **The notebook**: tonight's list.
- **Sleep timer** fades everything out; **Copy a link** shares the view, time, blend and tape.

Keys: **Space** plays or pauses the radio, **←** rewinds, **→** puts in a new tape.

Every sound, song and view is generated in the browser: there are no recordings or pictures, so it works offline and
there is nothing to license. Your blends, tapes, list and timer stay in this browser (localStorage).

## Files

- `ambience.js`: the sound recipes, loop rendering, the menu and specials (no DOM; `tests/rainlight-ambience.test.mjs`).
- `music.js`: the composer (no DOM; `tests/rainlight-music.test.mjs`).
- `mixer.js` and `deck.js`: Web Audio playback of the sounds and the tapes, sharing one AudioContext.
- `views.js`: the window. `app.js`: the café.

Rainlight grew out of two earlier tools, Rain Window (the sounds) and Night Tape (the radio), and the café room in the
studio's game launcher.
