mod dialog;
mod folder;
mod notes;

use std::path::PathBuf;
use std::sync::RwLock;

use serde::Serialize;
use tauri::{Manager, State, WebviewWindow};

struct Storage {
    root: RwLock<PathBuf>,
    default: PathBuf,
    /// Where the chosen folder is remembered.
    setting: PathBuf,
    /// True when TODAYNOTES_DIR decides the folder.
    locked: bool,
}

impl Storage {
    fn root(&self) -> PathBuf {
        self.root.read().expect("folder lock").clone()
    }
}

#[derive(Serialize)]
struct Folder {
    path: String,
    is_default: bool,
    locked: bool,
}

fn describe(storage: &Storage) -> Folder {
    let root = storage.root();
    Folder {
        is_default: root == storage.default,
        path: root.to_string_lossy().into_owned(),
        locked: storage.locked,
    }
}

fn change_folder(storage: &Storage, chosen: PathBuf) -> Result<Folder, String> {
    if storage.locked {
        return Err("The folder is set by TODAYNOTES_DIR".into());
    }
    folder::save(&storage.setting, &storage.default, &chosen)?;
    *storage.root.write().expect("folder lock") = chosen;
    Ok(describe(storage))
}

#[tauri::command]
fn notes_folder(storage: State<Storage>) -> Folder {
    describe(&storage)
}

// The page cannot name a folder: it only comes from the system's folder picker.
// Async, because a blocking dialog must not run on the main thread.
#[tauri::command]
async fn choose_folder(
    window: WebviewWindow,
    storage: State<'_, Storage>,
) -> Result<Option<Folder>, String> {
    match dialog::pick_folder(&window, &storage.root()).await? {
        Some(path) => change_folder(&storage, path).map(Some),
        None => Ok(None),
    }
}

#[tauri::command]
fn use_default_folder(storage: State<Storage>) -> Result<Folder, String> {
    change_folder(&storage, storage.default.clone())
}

/// Saves a copy wherever the user picks. Returns the path, or None if cancelled.
#[tauri::command]
async fn save_as(
    window: WebviewWindow,
    name: String,
    ext: String,
    content: String,
) -> Result<Option<String>, String> {
    let kind = match ext.as_str() {
        "txt" => "Plain text",
        "md" => "Markdown",
        "html" => "HTML",
        _ => return Err(format!("Unknown format: {ext}")),
    };
    let file_name = format!("{name}.{ext}");
    let Some(path) = dialog::pick_save_file(&window, &file_name, kind, &ext).await? else {
        return Ok(None);
    };
    notes::write_atomic(&path, &content)
        .map_err(|e| format!("Could not save {}: {e}", path.display()))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Opens a web or mail address in the system's own program. Nothing else is opened, so a
/// link in a note can never start a file or a program.
#[tauri::command]
fn open_link(url: String) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    let allowed = lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("mailto:");
    let clean = url.len() <= 2048
        && !url.chars().any(|c| c.is_whitespace() || c.is_control() || matches!(c, '"' | '^'));
    if !allowed || !clean {
        return Err("Only web and mail addresses can be opened".into());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("explorer.exe")
            .arg(&url)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Could not open the link: {e}"))
    }
    #[cfg(not(windows))]
    {
        Err("Opening links is not supported on this system yet".into())
    }
}

#[tauri::command]
fn list_notes(storage: State<Storage>) -> Vec<String> {
    notes::list(&storage.root())
}

#[tauri::command]
fn read_note(storage: State<Storage>, path: String) -> Result<Option<String>, String> {
    notes::read(&storage.root(), &path)
}

#[tauri::command]
fn write_note(storage: State<Storage>, path: String, content: String) -> Result<(), String> {
    notes::write(&storage.root(), &path, &content)
}

// Async so that searching many files never blocks the window.
#[tauri::command]
async fn search_notes(storage: State<'_, Storage>, query: String) -> Result<Vec<notes::Hit>, String> {
    Ok(notes::search(&storage.root(), &query))
}

#[cfg(desktop)]
fn desktop_plugins(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    use tauri_plugin_window_state::StateFlags;
    builder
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
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = desktop_plugins(builder);
    builder
        .setup(|app| {
            let default = app.path().document_dir()?.join("TodayNotes");
            let setting = app.path().app_config_dir()?.join("folder.txt");
            // TODAYNOTES_DIR points the app at another folder, e.g. for testing.
            let forced = std::env::var_os("TODAYNOTES_DIR").map(PathBuf::from);
            let locked = forced.is_some();
            let root = forced.unwrap_or_else(|| folder::load(&setting, &default));
            app.manage(Storage { root: RwLock::new(root), default, setting, locked });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_notes,
            read_note,
            write_note,
            search_notes,
            notes_folder,
            choose_folder,
            use_default_folder,
            save_as,
            open_link
        ])
        .run(tauri::generate_context!())
        .expect("error while running TodayNotes");
}
