# CLAUDE.md: TodayNotes

Instructions for this project only.

## Status: version 3.1.0 built

The user gave the go-ahead on 29 November 2026, accepting the proposed stack and the default for every open question. Version 1.1.0 (same day) added a choosable save folder and "Save as" to plain text, Markdown and HTML; it was installed over 0.1.0 and launched the same day. Version 1.2.0 (6 December 2026) added a compact-size button, a global read-only view (Ctrl+E) and an eye button that shows the output of HTML and MD blocks; it was installed over 1.1.0 and launched the same day. Version 1.3.0 (6 December 2026) folds the title bar controls into a menu below 720 px wide and adds a keyboard shortcuts window. Version 1.4.0 (6 December 2026) added links in Notes (`[text](address)`, Ctrl+K). Version 1.4.1 (6 December 2026) lets Ctrl+L and Ctrl+. switch a bullet and a checkbox into each other. Versions 1.3.0, 1.4.0 and 1.4.1 were each installed over the one before and launched the same day; each version has an installer attached to its GitHub release (v1.3.0, v1.4.0, v1.4.1, v2.3.0, v2.3.1, v2.3.2). Version 2.3.0 (6 December 2026, the user asked for "v2.3") added a fourth mode, Code, next to HTML: plain code blocks with a per-block language picker and no output view. It was installed over 1.4.1, launched and found responding; Code mode was tried in the browser preview only, not by hand in the installed app. Version 2.3.1 (6 December 2026) reordered the modes to Code, Notes, HTML, MD. It was installed over 2.3.0 and launched the same day, Version 2.3.2 (6 December 2026) crosses off (line-through, display only) every list line indented under a ticked checkbox without ticking their boxes (`crossed` in `build`, `src/editor/notes.ts`); it was checked in the browser preview, then installed over 2.3.1 and launched, and is what runs on the user's PC. On 6 December 2026 the user chose the MIT licence (`LICENSE`, copyright "sabarinaths17") and made the GitHub repo public so the Instagram reel can point people to the releases page; the commit history keeps their email as it was, by their choice. Dependency licences were checked that day: all MIT, Apache, BSD, ISC, Zlib or similar, plus five MPL-2.0 Rust crates used unmodified. The installer is unsigned (Windows shows "Windows protected your PC"; README explains). See [README.md](README.md) for run, build, test and shortcut details. Build commands: `npm install`, `npm test`, `cargo test --manifest-path src-tauri/Cargo.toml`, `npm run tauri build`.

### Where things stand (12 December 2026)

**Released: version 3.1.0** (23 December 2026, GitHub release v3.1.0, installer and debug-signed APK): the window is reset to 380 by 480 if it was saved at a sliver size (closed while minimised), and the full-screen button stays in the title bar of the Windows app at any width. Neither was tried by hand in the installed app. Before that, **3.0.0** (23 December 2026, GitHub release v3.0.0 with the Windows installer and a debug-signed APK, built from the Drive-scope-`drive` source; the "Before version 3 can be public" list below is still open). Before that, 2.3.2 was the latest (Windows installer only). On 13 December 2026 the user ran /commit-n-push twice, so the version 3 source below, tabs included, is in the public repo. No release was made and **no APK is published**; the user wants the APK kept off GitHub until they say. **Do not commit, push or release until the user says.**

**Version 3 (in progress, unreleased): Android app, Google Drive sync and tabs.** When the user releases it, the APK goes on the GitHub release too. The version numbers say 3.0.0 (bumped on 13 December 2026 with tabs).

- Done: Android build (debug APK, `src-tauri/target/TodayNotes_2.3.2_android-test.apk`), phone layout fixes, sync rules, Drive connection, Google sign-in on Android; 81 tests passed then. A Google Drive window (account, folder, last sync) was added on 13 December, installed on the phone the same day, where it showed the account, folder and a fresh last-sync time.
- The user set up the Google Cloud project with a test user and an Android client, and reported on 12 December that the phone syncs. The Drive folder was not checked by us.
- Tabs (13 December 2026): each open day is a tab; see the Tabs section below. 87 tests passed. Checked in the browser preview at desktop width and at 380 by 480, and the four shortcuts in a separate debug build of the desktop app. 3.0.0 was installed on the PC and on the phone on 13 December 2026; on the phone the tab count button and list were seen working. The Drive window has a Switch account button (Android account picker, then `setAccount`); an account change clears the sync base so same-day files merge. The button was seen on the phone; tapping it (the account picker and an actual switch) has not been tried. The 3.0.0 build with it is on both the PC and the phone. An Instagram story image for v3 is in the reels folder (`out/story-v3-tabs.png`); it says the v3 download is coming soon.
- Android launcher icon (23 December 2026): it was Tauri's default; now made from `app-icon.svg` (note glyph on `#2D2A26`, adaptive). Files are kept in `src-tauri/android/res/` (see its README), since `gen/` is not in git. Installed on the phone over adb; the home screen was not looked at.
- PC side: `H:\My Drive\TodayNotes` (Google Drive for desktop) did not exist when checked, and the PC app still uses `Documents\TodayNotes`.

**Before version 3 can be public** (anyone signing in with their own account):

1. Replace the full `drive` scope with `drive.file`. `drive` is restricted: unverified apps are capped at 100 users, and verification needs a paid yearly security assessment.
2. Build sign-in and sync into the Windows app. With `drive.file` the phone cannot see files uploaded by Drive for desktop.
3. Sign the APK with a permanent release key and register its SHA-1 (keep the key out of the repo).
4. Set the Google project to In production and publish a privacy page.
5. Check Android developer verification rules for installs outside the Play Store.
6. Add a way to sign out, and test sync (including Switch account) on more than one device and account.

**Installing on this PC:** run the installer in the Terminal panel (`run_in_terminal`), not from Claude's shell, which writes to a private copy of AppData. On 13 December 2026 the user's real install was still 0.1.0, so the earlier "installed and launched" notes above referred to that private copy.

### Code map

| Path | Contents |
|---|---|
| `src/editor/` | Notes elements (`syntax`, `rules`, `commands`, `notes`) and the terminal editor (`code`) |
| `src/lib/` | File naming and blocks, autosave, Tauri bridge, "Save as" conversion (`export`), output view documents (`preview`) |
| `src/ui/` | Day page and blocks, sidebar, tabs, "Save as" and Settings dialogs, icons |
| `src-tauri/src/notes.rs` | File storage and search |
| `src-tauri/src/folder.rs` | The chosen save folder, kept in `folder.txt` in the app config folder |
| `src-tauri/src/dialog.rs` | System folder and save dialogs (Windows only) |

- Google Drive sync (12 December 2026, Android only so far): rules in `src/lib/sync.ts`, Drive calls in `src/lib/drive.ts`, timing and sign-in in `src/lib/drive-sync.ts`, the Drive window in `src/ui/dialogs.ts`, native code in `src-tauri/android/` (copied into `gen/`, see its README), CSP in `src-tauri/tauri.android.conf.json`. It uses the full `drive` scope so it can see files Google Drive for desktop uploads to `My Drive/TodayNotes`. Files are never deleted by sync. The PC app does not re-read an open day, so typing there can overwrite changes that arrived from the phone. Link no billing account.

### Measured on the 0.1.0 release build, 29 November 2026

| Measure | Result | Target |
|---|---|---|
| App executable | 3.5 MB | installer under 10 MB |
| Installer (unsigned; silent per-user install succeeded) | 1.3 MB | under 10 MB |
| Idle private working set, 7 processes | 73 to 107 MB across runs, mostly 87 to 95 MB | under 100 MB, not always met |
| Idle private bytes (committed memory), same runs | 127 to 167 MB | the target above is not met by this measure |
| Window shown after launch | 0.9 to 1.3 s; 1.7 s on the first ever launch | under 1 s, not reliably met |
| Idle CPU | 0 s over 10 s in the final three runs | about 0% |

For 1.1.0 only the sizes were measured again: executable 3.5 MB, installer 1.3 MB.

### Notes for later work

- Do not add `tauri-plugin-dialog`: on 29 November 2026 it forced Tauri back from 2.13 to 2.12. `rfd` is used directly, as a Windows-only dependency.
- The page never supplies a file system path: folders and save targets come only from system dialogs.
- Changing the save folder never moves or deletes notes. Unsaved text must be written before the switch.
- `marked` is used only for MD to HTML export and is loaded on demand.
- To test the real app without touching the user's notes, build with `--config` overriding `identifier`, and put a scratch path in that identifier's `folder.txt`. WebView2 remote debugging (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`) allows driving the page.
- "Use default" in Settings is covered by a Rust test only, not tried in the running app.
- The browser preview below 768 px wide pretends to be Android, which changes how CodeMirror receives Enter. Test typing at desktop width or in the real app.
- Android key handling in Notes mode was tried once, on one phone and keyboard (see the test APK note below).
- A debug test APK (arm64) was first built on 11 December 2026; on 12 December it was installed on the user's phone and opened to today's note with the layout intact. The same day, typing in Notes mode was tried there through the on-screen keyboard (adb taps): checkbox button, Enter, Enter on an empty item, numbered list, Backspace, `- ` bullet, ticking and persistence after a restart all worked. Not tried: indent, the other modes, the sidebar. Three problems found then were fixed the same day: the footer stays above the keyboard (`android:windowSoftInputMode="adjustResize"` on the activity in `gen/android/app/src/main/AndroidManifest.xml`, to be re-added after `tauri android init`; checked on Android 13 only), the phone footer has Indent and Outdent buttons, and Notes asks the keyboard for autocorrect and capitals (`onPhone` in `src/lib/phone.ts`). On that phone Gboard offered corrections but did not apply them itself. Build: `npm run tauri android build -- --debug --apk --target aarch64`, with `ANDROID_HOME`, `NDK_HOME` and `JAVA_HOME` (JDK 21) set for that shell. `src-tauri/gen/` is ignored by git, so after `tauri android init` remove `enableEdgeToEdge()` (and its import) from `MainActivity.kt` again, or the title bar sits under the status bar. Choose folder, Save as and opening links do not work on Android.
- CodeMirror runs transaction filters from last listed to first; the order in `src/editor/rules.ts` depends on this.
- The window starts hidden and the page shows it, so window-state restores only size, position and maximised state.
- Strikethrough is Ctrl+T (also Ctrl+Shift+X). Formatting applies to the selection or the word at the cursor.
- Deleting a block cannot be undone, so a block with text needs a second click.
- Renamed from StickyNotes to TodayNotes on 29 November 2026 (identifier `local.todaynotes`, GitHub repo `today-notes`). The local project folder kept its old name.
- The icon source is `app-icon.svg` (the user chose the "night sticky" design). Regenerate with `npx tauri icon app-icon.svg`, then delete the `android` and `ios` icon folders. The installer uses the same icon (`bundle.windows.nsis.installerIcon`).
- Code mode languages are listed in `src/lib/languages.ts` and loaded on demand in `loadLanguage` (`src/editor/code.ts`): JavaScript, TypeScript and CSS come with the HTML editor already in the main bundle, JSON has its own small package, and the rest use `@codemirror/legacy-modes`, each a separate file (1 to 37 kB) fetched on first use. To add a language, add it to both places. The Rust file layout check (`MODES` in `notes.rs`) must list a new mode too.
- Output view: which modes get the eye button is `canPreview` in `src/lib/preview.ts`. Output is shown in a frame with `sandbox="allow-same-origin"` (no scripts, and the CSP blocks them too), so HTML with scripts or remote images shows without them.
- Title bar: `.quick` holds pin, theme, view, compact and info. Wide, it is inline; below 720 px it is a menu opened by `.more`. Button text comes from `setButton` in `src/main.ts` and only shows in the menu. The shortcut list is `SHORTCUTS` in `src/ui/dialogs.ts`: add new keys there.
- Links: `link` span in `src/editor/syntax.ts` (`normalizeUrl` accepts only http, https and mailto), `link` command in `commands.ts`, opening through the `linkOpener` facet and the Rust `open_link` command, which starts `explorer.exe` with the address (Windows only). Other spans are not read inside a link's address. Opening a link in the real app was not tried by hand.
- Ctrl+L and Ctrl+. (`makeElement` in `commands.ts`) create an element on a plain line and switch bullet and checkbox into each other (checked state is dropped going to a bullet). Numbers, headings and dividers are never changed by them; this is the one exception to "delete and create a new one" for changing an element's type.
- Read-only keeps checkboxes tickable on purpose. The compact button needs the `core:window:allow-set-size` permission.
- 1.2.0 was checked in the browser preview only (read-only, HTML and MD output); the compact button was not tried in the real app.
- Not yet checked by hand: the midnight rollover, dragging the window by its title bar, and remembering window size between launches.

## Goal

A modern, minimal clone of Windows Sticky Notes with Markdown-style writing tools, daily notes and four modes (Code, Notes, HTML, MD). Windows first. Android was a later target; work on it started on 11 December 2026 (version 3).

## Priorities

1. Very low RAM use and small install size.
2. Fast start and instant typing.
3. Clean, minimal design.

## Stack

- **Tauri 2** (Rust backend, the system's WebView2), so no browser is bundled.
- **Plain TypeScript** with no UI framework.
- **CodeMirror 6** as the editor, loading only the extensions that are needed.
- **Plain files on disk** for storage, with no database.

Targets, to be measured on a release build and reported honestly:

| Measure | Target |
|---|---|
| Installer size | under 10 MB |
| Idle private memory, all app processes including WebView2 | under 100 MB |
| Cold start | under 1 second |
| Idle CPU | about 0% |

WebView2 sets a floor on memory use. If much lower memory is required, a native toolkit is needed, and the editor takes considerably more work.

## Sticky Notes baseline

- Compact, resizable note window that remembers its size and position.
- Autosave, with no Save button.
- Bold (Ctrl+B), italic (Ctrl+I), underline (Ctrl+U) and strikethrough.
- Search across all notes.
- Always-on-top (pin) toggle.

## Views

- **Condensed view:** sticky-note size. This is the everyday view.
- **Full-screen view:** comprehensive layout with the sidebar and a wider editor.
- One control switches between them. Every feature works in both.

## Modes

A mode switcher offers **Code**, **Notes** (default, and the mode the app opens on), **HTML** and **MD**, in that order. The order is `MODES` in `src/lib/files.ts` and drives both the switcher and the sidebar.

### Notes mode (default)

The writing tools below apply here.

### HTML mode

- Looks like a terminal: monospace font, dark console styling, syntax highlighting.
- Code is organised in blocks. Each block has a horizontal tab bar as its header.
- The first block exists and is open by default. The user enters code, scrolls down, adds the next block, and so on, in one vertically scrolling page.

### Code mode

- The same terminal look and blocks as HTML mode, but for any code: no output view (no eye button).
- Each block has a language picker. A new block starts in the previous block's language.
- Stored as `Code/<year>/<MON>/<DD-MM-YY>.txt`; every block starts with a `<!-- block language -->` line (`splitCode` and `joinCode` in `src/lib/files.ts`).

### MD mode

- A separate mode for Markdown files, with the same block layout.

### Blocks in Notes mode

Notes follow the same block format: the first note block is open by default, and more can be added below it in the same day's page.

## Writing tools (Notes mode)

| Input | Result |
|---|---|
| Ctrl+L | Checkbox on the current line |
| Ctrl+. | Bullet point on the current line |
| `- ` or `* ` at line start | Bullet point |
| `1. ` at line start | Numbered item |
| `# ` to `###### ` at line start | Heading H1 to H6 |
| `---` on its own line, then Enter | Horizontal divider |
| Tab / Shift+Tab | Indent / outdent |

### List behaviour (follows Obsidian)

- Tab indents bullets, numbered items and checkboxes to any depth.
- Enter on a list item that has text creates the next item of the same type at the same indent. A new checkbox is unchecked.
- Numbered lists continue automatically and renumber when items are added, removed or moved. Each indent level is numbered separately.
- Enter on an empty item outdents it one level. At the top level it removes the marker.
- Backspace at the start of an item removes the marker and leaves plain text. A further Backspace behaves normally.
- Clicking a checkbox toggles it.

### Permanent elements

- Once an element is created (checkbox, bullet, number, heading, divider), it stays rendered.
- **There is no live-preview editing.** Moving the cursor onto an element never reveals its Markdown syntax.
- To change an element's type or heading level, the user deletes it and creates a new one, as on a physical sticky note.
- Text inside an element stays editable. Undo (Ctrl+Z) works as usual.

## Daily notes

- On launch, the app opens **today's note**, titled automatically with today's date.
- If today's note does not exist, the app creates it.
- If the app is still running at midnight, it moves to the new day's note when next used.
- Earlier notes remain available from the sidebar.

## Sidebar

- Opened and closed with a hamburger icon at the top left. Collapsible.
- Shows every earlier file from all four modes, in this structure:

```text
Notes/
  2026/
    NOV/
      28-11-26
      29-11-26
HTML/
  2026/
    NOV/
      29-11-26
MD/
  2026/
    NOV/
      29-11-26
```

- Order: mode, then year, then month, then date.
- Month folders use three capital letters: JAN, FEB, MAR, APR, MAY, JUN, JUL, AUG, SEP, OCT, NOV, DEC.
- Years, months and dates are listed in ascending order. Months follow calendar order, not alphabetical order.
- Date files use **DD-MM-YY** (for example `29-11-26`).
- Folders expand and collapse. Today's file is highlighted.

## Storage

- The folders on disk mirror the sidebar structure.
- Files are `.md` for Notes and MD modes, `.html` for HTML mode and `.txt` for Code mode, readable in any editor.
- Default location: a `TodayNotes` folder in the user's Documents. Settings can choose another folder.
- "Save as" writes a copy of the open day as `.txt`, `.md` or `.html`.
- Writes are debounced and safe against a crash (write to a temporary file, then rename).
- The app works fully offline, with no accounts and no telemetry. The one exception is Google Drive sync (version 3), which is off until the user signs in.

## Tabs (version 3)

- A tab is one day's file (mode and date). Opening a file from the sidebar or mode switcher adds or selects its tab.
- At launch today's Notes file is on screen; the tabs left open last time are kept (`setting:tabs` in localStorage). Tabs whose files are gone are dropped (`restoreTabs` in `src/lib/tabs.ts`).
- 720 px wide or more: a strip above the page. Narrower, and on the phone: a count button in the title bar opens the list.
- Ctrl+Tab / Ctrl+Shift+Tab move in strip order; the list shows while Ctrl is held (Ctrl+Esc is the Windows Start menu, so Esc cannot cancel there). Ctrl+W closes, Ctrl+Shift+T reopens (closed list is not kept between launches). Closing never deletes a file, and today's Notes tab cannot be closed when it is the only one.
- Only the tab on screen has editors in memory, so undo history does not survive a tab switch.

## Themes

- **Light:** based on Claude's warm off-white background (about `#FAF9F5`), dark warm-grey text and a terracotta accent (about `#D97757`).
- **Dark:** designed for this app; a warm charcoal with the same accent.
- A toggle switches themes. The first launch follows the Windows setting.
- HTML mode keeps its terminal look in both themes.

## Design

Modern and minimal: generous spacing, few controls, no decoration that costs memory or startup time. Use system fonts unless there is a clear reason to bundle one.

## Working rules

- Check each new dependency against the size and memory targets before adding it.
- Test list, numbering, indent and permanent-element behaviour with automated tests.
- Verify in the running app before reporting a feature as done.

## Decisions

Defaults the user accepted when building started.

| # | Question | Decision |
|---|---|---|
| 1 | Date file name: `29-11-26` or `29-NOV-26`? | `29-11-26` |
| 2 | Does "blocks with horizontal tabs" mean stacked blocks down the page, or a tab strip across the top? | Stacked blocks |
| 3 | Does HTML mode need a rendered preview? | No, code only |
| 4 | How should MD mode differ from Notes mode? | Raw Markdown in the terminal style |
| 5 | Can earlier days be edited, or only viewed? | Editable |
| 6 | Include Sticky Notes colours, images and multiple floating windows? | Not in the first version |
| 7 | App name? | TodayNotes |
