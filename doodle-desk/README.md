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

- **QuickShape**: at the end of a stroke, hold still for half a second and it snaps to a straight line, an ellipse or a box.
- **Mirror** (S) draws on both sides of the page. **Steady hand** smooths shaky lines.
- **Alt + click** picks a colour off the page. **[** and **]** change the size. **Ctrl+Z** / **Ctrl+Shift+Z** undo and redo.
- Sheets (layers) can be hidden, renamed, reordered, faded or thrown away.
- **Watch it drawn** replays the picture from a blank page; **Timelapse GIF** saves that replay.

The page saves itself in this browser (IndexedDB) and nothing is uploaded. **Save picture** downloads a PNG.

## Files

- `core.js`: tools, palette, stroke maths, shape recognition, fill, history (no DOM; tested in `tests/doodle-desk.test.mjs`).
- `brushes.js`: how each tool lays paint down, shared by drawing and the timelapse. `app.js`: the page.
