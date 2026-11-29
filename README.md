# StickyNotes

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
| Ctrl+Z / Ctrl+Y | Undo / redo |

Typing `- `, `1. `, `# ` or `- [ ] ` at the start of a line creates that element. Type `---` and press Enter for a divider. To remove an element, press Backspace at the start of its text.

Bold, italic, underline and strikethrough apply to the selected text, or to the word at the cursor.

## Where notes are kept

`Documents\StickyNotes\<Mode>\<Year>\<MMM>\<DD-MM-YY>.md` (`.html` in HTML mode). Blocks within a day are separated by a `<!-- block -->` line.

Set the `STICKYNOTES_DIR` environment variable to use a different folder.

The app reads a file when you open it. Changes made to that file by another program while it is open are overwritten by your next edit.
