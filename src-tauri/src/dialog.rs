//! The system's folder and save dialogs. Windows only for now.

use std::path::{Path, PathBuf};

use tauri::WebviewWindow;

#[cfg(windows)]
pub async fn pick_folder(window: &WebviewWindow, start: &Path) -> Result<Option<PathBuf>, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_parent(window)
        .set_title("Choose where notes are saved")
        .set_directory(start)
        .pick_folder();
    Ok(picked.await.map(|handle| handle.path().to_path_buf()))
}

#[cfg(windows)]
pub async fn pick_save_file(
    window: &WebviewWindow,
    file_name: &str,
    kind: &str,
    ext: &str,
) -> Result<Option<PathBuf>, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_parent(window)
        .set_file_name(file_name)
        .add_filter(kind, &[ext])
        .save_file();
    Ok(picked.await.map(|handle| handle.path().to_path_buf()))
}

#[cfg(not(windows))]
pub async fn pick_folder(_: &WebviewWindow, _: &Path) -> Result<Option<PathBuf>, String> {
    Err("Choosing a folder is not supported on this system yet".into())
}

#[cfg(not(windows))]
pub async fn pick_save_file(
    _: &WebviewWindow,
    _: &str,
    _: &str,
    _: &str,
) -> Result<Option<PathBuf>, String> {
    Err("Save as is not supported on this system yet".into())
}
