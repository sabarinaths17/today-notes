mod notes;

use std::path::PathBuf;

use tauri::{Manager, State};
use tauri_plugin_window_state::StateFlags;

struct Root(PathBuf);

#[tauri::command]
fn list_notes(root: State<Root>) -> Vec<String> {
    notes::list(&root.0)
}

#[tauri::command]
fn read_note(root: State<Root>, path: String) -> Result<Option<String>, String> {
    notes::read(&root.0, &path)
}

#[tauri::command]
fn write_note(root: State<Root>, path: String, content: String) -> Result<(), String> {
    notes::write(&root.0, &path, &content)
}

// Async so that searching many files never blocks the window.
#[tauri::command]
async fn search_notes(root: State<'_, Root>, query: String) -> Result<Vec<notes::Hit>, String> {
    Ok(notes::search(&root.0, &query))
}

pub fn run() {
    tauri::Builder::default()
        // Must be first: a second launch focuses the running window instead of
        // starting a second copy that could overwrite the same files.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        // Visibility is left out: the page shows the window once the note is on screen.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .setup(|app| {
            // STICKYNOTES_DIR points the app at another folder, e.g. for testing.
            let root = match std::env::var_os("STICKYNOTES_DIR") {
                Some(dir) => PathBuf::from(dir),
                None => app.path().document_dir()?.join("StickyNotes"),
            };
            app.manage(Root(root));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_notes,
            read_note,
            write_note,
            search_notes
        ])
        .run(tauri::generate_context!())
        .expect("error while running StickyNotes");
}
