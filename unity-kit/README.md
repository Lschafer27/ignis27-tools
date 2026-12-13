# Ignis Unity Kit

Two halves that work together:

- **[`package/`](package/)**: a Unity package (2022.3 or newer) with an in-game wiki window, a sound and ambience
  player, stable line codes for dialogue and objectives, and command-line screenshot flags for built players.
  Install it from **Package Manager > Add package from git URL**:
  `https://github.com/Lschafer27/ignis27-tools.git?path=/unity-kit/package`. Its [README](package/README.md) covers each piece.
- **The Wiki Book Editor** (`index.html` here): write the wiki as a card catalogue (drawers are categories, index cards
  are pages) with a live picture of how the game's window will show it, and save the JSON book the package reads. Its
  **Line codes** tab gives every line of a pasted script the same code the game shows, so a playtester's note leads back
  to the line.

The editor's rules (search ranking, category order, line codes, text clean-up) are a JavaScript copy of the package's C#.
They are kept equal by tests on both sides: `tests/unity-kit.test.mjs` here, and the package's EditMode tests, which
load a book the editor saved (`package/Tests/Editor/Fixtures/field-guide.json`) and expect the same search results.

## Running the package tests

Make an empty Unity project, add the package (from disk or git URL), and list it as testable in
`Packages/manifest.json`:

```json
"testables": ["com.ignis27.unity-kit"]
```

Then **Window > General > Test Runner > EditMode > Run All**, or from a command line:

```
Unity -batchmode -projectPath <project> -runTests -testPlatform EditMode -testResults results.xml
```
