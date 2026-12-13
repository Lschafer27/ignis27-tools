# Rain Window

An ambience mixer seen from a window seat. Turn a knob on the sill to bring a sound in; pick a mood postcard for a ready-made
mix; save your own mixes or copy a link that opens the same mix elsewhere. The sleep timer fades everything out.

Every sound is generated in your browser: filtered noise for rain, wind, waves, the stream and the two noise colours; resonant
drips on the glass; a crackle model for the fire; chirp, tick and purr generators. Each loop is rendered once, made seamless,
and then mixed live with Web Audio. Thunder and wind chimes come at random times. There are no recordings, so there is
nothing to licence and nothing to download.

The window scene follows the time of day. **Still window** stops the scene's motion (it is slow anyway).

## Files

- `core.js`: the sound recipes, loop rendering, moods and mix links (no DOM; tested in `tests/rain-window.test.mjs`).
- `audio.js`: the Web Audio engine. `scene.js`: the view through the window. `app.js`: the page.
