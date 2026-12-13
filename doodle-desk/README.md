# Doodle Desk

A sketchbook on your desk. Pick a tool from the cup, a colour from the paint tin, and draw; with a pen, strokes follow its
pressure.

| Tool | Key | |
|------|-----|-|
| Pencil | P | grainy, light |
| Ink pen | I | smooth lines that thin and swell |
| Marker | M | flat, see-through colour that doesn't build up within a stroke |
| Watercolour | W | soft wet edges |
| Eraser | E | rubs out on the current sheet |
| Fill | G | fills an enclosed area; it sees lines on every sheet |
| Stencil | U | drag out a line, arrow, box, rounded box, ellipse, triangle, diamond, polygon, star or heart: outline, filled or both. **Cut** mode rubs the shape out instead, so you can build forms by adding and cutting. Shift keeps it even, Alt grows it from the middle |
| Scissors | L | draw round anything to cut it out; drag the piece, turn it with the round handle, size it with the square one, flip, copy, fill, delete it, or keep only it |

- **QuickShape**: at the end of a stroke, hold still for half a second and it snaps to a straight line, an ellipse or a box.
- **Mirror** (S) draws on both sides of the page. **Steady hand** smooths shaky lines.
- **Alt + click** picks a colour off the page. **[** and **]** change the size.
- **Undo** and **Redo** sit under the page (or Ctrl+Z / Ctrl+Shift+Z). With a cut-out piece, Enter puts it down, Esc lets go and Delete throws it away.
- Sheets (layers) can be hidden, renamed, reordered, faded or thrown away.
- **Watch it drawn** replays the picture from a blank page; **Timelapse GIF** saves that replay.

The page saves itself in this browser (IndexedDB) and nothing is uploaded. **Save picture** downloads a PNG.

## Files

- `core.js`: tools, palette, stroke maths, shape recognition, fill, history (no DOM; tested in `tests/doodle-desk.test.mjs`).
- `brushes.js`: how each tool lays paint down, shared by drawing and the timelapse. `app.js`: the page.
