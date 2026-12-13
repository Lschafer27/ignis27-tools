# Night Tape

A lofi tape deck that writes its own music. Each tape is a seed: it picks a chord progression, a song form, a bass line, a
melody instrument and a drum pattern, and the deck plays it through a tape chain (wow and flutter, soft saturation, a tone
filter, hiss and vinyl dust), with rain under it if you turn the rain knob up.

- **New tape** (→) puts in a fresh tape, **Rewind** (←) goes back to the start of this one; **Space** plays and pauses.
- Tempo, warmth, wobble, hiss, rain and volume each have a knob.
- Put a tape you like on the shelf, or copy its link: the same seed always plays the same song.

The music is generated in the browser; no tracks are streamed or stored.

## Files

- `core.js`: the composer (progressions, form, voicing, melody, swing), no DOM; tested in `tests/night-tape.test.mjs`.
- `audio.js`: the deck (instruments, tape chain, scheduler). `app.js`: the page.
