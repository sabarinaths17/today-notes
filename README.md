# TodayNotes

A small daily-notes app for Windows with checkboxes, lists, headings and dividers, plus terminal-style HTML, Code and Markdown modes.

## Download

Get the installer from the [latest release](https://github.com/sabarinaths17/today-notes/releases/latest): download the `setup.exe` file (about 1.4 MB) and run it. TodayNotes is for Windows 10 and 11, works offline, and keeps your notes as plain files in `Documents\TodayNotes`.

The installer is not code-signed yet, so Windows may show "Windows protected your PC". Click **More info**, then **Run anyway**.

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
| Ctrl+L | Checkbox; on a bullet it turns the bullet into a checkbox |
| Ctrl+. | Bullet; on a checkbox it turns the checkbox into a bullet |
| Tab / Shift+Tab | Indent / outdent |
| Ctrl+B, Ctrl+I, Ctrl+U | Bold, italic, underline |
| Ctrl+T | Strikethrough |
| Ctrl+Enter | Add a block |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous tab (hold Ctrl to choose, let go to open) |
| Ctrl+W | Close the tab |
| Ctrl+Shift+T | Reopen the last closed tab |
| Ctrl+Shift+F | Search all notes |
| Ctrl+S | Save now (saving is automatic) |
| Ctrl+Shift+S | Save a copy as plain text, Markdown or HTML |
| Ctrl+, | Settings |
| Ctrl+K | Link: select text first, or paste an address over selected text |
| Ctrl+E | Read-only view on or off (the book button in the footer does the same) |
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

## Compact size, read-only view and output view (1.2.0)

- The **compact** button in the title bar (next to the full-screen button) returns the window to the opening size, 380 by 480, from any size, including full screen.
- **Read-only view** (Ctrl+E): nothing can be typed or deleted and blocks cannot be added, but text can be selected and checkboxes can still be ticked, as in Obsidian. It is off at every launch.
- **Output view**: HTML and MD blocks have an eye button in the block header. It swaps the code for its output; click again to return to the code. HTML is shown as a browser would show it, with no scripts, and links do nothing. Markdown is rendered in the app's colours. Notes blocks have no output view.

## Title bar controls and shortcut list (1.3.0)

Pin, theme, full-screen, compact size and a new **Keyboard shortcuts** (info) button sit in the title bar when the window is 720 px wide or more. In a narrower window they fold into one controls menu at the top right, with a name beside each icon. Resizing switches between the two by itself. The shortcuts window also lists the typing rules for Notes (bullets, numbers, headings, dividers).

## Links (1.4.0)

In Notes mode, select text and press Ctrl+K (or the link button in the footer) and type a web or email address; the text becomes a link. Pasting an address over selected text does the same, and Ctrl+K inside a link changes where it goes. Links show as underlined text in the accent colour, with the address hidden like other Notes syntax. Ctrl+click opens one while editing; a plain click opens it in read-only view. Links in the output view of HTML and MD blocks open the same way. Only http, https and mailto addresses are accepted, and they open in the system's own browser or mail program. Save as turns links into `text (address)` in plain text and real links in HTML; Markdown keeps `[text](address)`.

## Code mode (2.3.0)

The footer has four modes, in this order: Code, Notes, HTML and MD (the sidebar uses the same order; the app still opens on Notes). **HTML** is unchanged: HTML blocks with the eye button that shows their output. **Code** has the same terminal look and blocks but no output view, and each block has its own language picker (plain text, JavaScript, TypeScript, JSON, CSS, Python, SQL, Shell, PowerShell, Rust, Go, C, C++, Java, C#, YAML). A new block starts in the language of the block before it. Highlighting for a language is fetched only when it is first used. Code days are stored in `Code/<year>/<MON>/<DD-MM-YY>.txt`, where each block starts with a line such as `<!-- block python -->`. Save as writes the code as written (`.txt`), fenced by language (`.md`) or in `<pre>` blocks (`.html`).

## Tabs (3.0.0, not released yet)

Every day you open is a tab, in any of the four modes. At launch today's note is on screen and the tabs left open last time are still there. In a window 720 px wide or more the tabs sit in a strip above the page; in a narrower one (and on a phone) a button with the tab count in the title bar opens the list. Ctrl+Tab and Ctrl+Shift+Tab move through the tabs: the list shows while Ctrl is held, and letting go opens the marked tab. Esc closes the list opened with the count button (with Ctrl held, Windows takes Esc for the Start menu). Close a tab with its × button, a middle click or Ctrl+W. Closing a tab never deletes the file.

## Android and Google Drive sync (in development)

The **Drive sync** window has a **Switch account** button. The notes on the phone are copied into the account you switch to, and nothing is deleted.

An Android app with optional Google Drive sync is being worked on. It is not released, and there is no APK to download yet. Building it needs the Android SDK and NDK; see [src-tauri/android/README.md](src-tauri/android/README.md).

## License

[MIT](LICENSE). Free to use, change and share.
