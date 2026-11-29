# TodayNotes

A small daily-notes app for Windows with checkboxes, lists, headings and dividers, plus terminal-style HTML and Markdown modes.

## Run and build

```powershell
npm install
```

```powershell
npm run tauri dev
```

```powershell
npm run tauri build
```

The installer is written to `src-tauri/target/release/bundle/nsis/`.

## Tests

```powershell
npm test
```

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

## Shortcuts

| Keys | Action |
|---|---|
| Ctrl+L | Checkbox |
| Ctrl+. | Bullet |
| Tab / Shift+Tab | Indent / outdent |
| Ctrl+B, Ctrl+I, Ctrl+U | Bold, italic, underline |
| Ctrl+T | Strikethrough |
| Ctrl+Enter | Add a block |
| Ctrl+Shift+F | Search all notes |
| Ctrl+S | Save now (saving is automatic) |
| Ctrl+Shift+S | Save a copy as plain text, Markdown or HTML |
| Ctrl+, | Settings |
| Ctrl+Z / Ctrl+Y | Undo / redo |

Typing `- `, `1. `, `# ` or `- [ ] ` at the start of a line creates that element. Type `---` and press Enter for a divider. To remove an element, press Backspace at the start of its text.

Bold, italic, underline and strikethrough apply to the selected text, or to the word at the cursor.

## Where notes are kept

`Documents\TodayNotes\<Mode>\<Year>\<MMM>\<DD-MM-YY>.md` (`.html` in HTML mode). Blocks within a day are separated by a `<!-- block -->` line.

To keep notes somewhere else, open **Settings** (bottom of the file list, or Ctrl+,) and choose a folder. Notes already saved are not moved; copy the `Notes`, `HTML` and `MD` folders yourself to bring them along.

## Save a copy

**Save as…** (bottom of the file list, or Ctrl+Shift+S) writes the open day, with all its blocks, as plain text, Markdown or HTML to any location. In HTML and MD modes the code is saved as written, except that MD to HTML renders the Markdown and HTML to Markdown wraps the code in a code fence.

The `TODAYNOTES_DIR` environment variable, if set, overrides the folder chosen in Settings.

The app reads a file when you open it. Changes made to that file by another program while it is open are overwritten by your next edit.
