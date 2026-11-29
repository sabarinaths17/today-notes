//! Which folder the notes are kept in, remembered between launches.

use std::fs;
use std::path::{Path, PathBuf};

use crate::notes::write_atomic;

/// The saved choice, or the default if none was saved. A saved folder is used even
/// when it is currently unreachable, so notes are never silently written elsewhere.
pub fn load(setting: &Path, default: &Path) -> PathBuf {
    fs::read_to_string(setting)
        .ok()
        .map(|text| PathBuf::from(text.trim()))
        .filter(|path| path.is_absolute())
        .unwrap_or_else(|| default.to_path_buf())
}

/// Checks that the folder accepts files, then remembers it. The default is stored
/// as "no choice", so it keeps following the Documents folder.
pub fn save(setting: &Path, default: &Path, chosen: &Path) -> Result<(), String> {
    let probe = chosen.join(".todaynotes-write-test");
    fs::create_dir_all(chosen)
        .and_then(|_| fs::write(&probe, ""))
        .and_then(|_| fs::remove_file(&probe))
        .map_err(|e| format!("Cannot write to {}: {e}", chosen.display()))?;
    let fail = |e: std::io::Error| format!("Could not remember the folder: {e}");
    if chosen == default {
        match fs::remove_file(setting) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(fail(e)),
            _ => Ok(()),
        }
    } else {
        write_atomic(setting, &chosen.to_string_lossy()).map_err(fail)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_the_chosen_folder() {
        let base = std::env::temp_dir().join(format!("todaynotes-folder-{}", std::process::id()));
        let setting = base.join("config").join("folder.txt");
        let default = base.join("default");
        let chosen = base.join("My Notes");
        assert_eq!(load(&setting, &default), default);
        save(&setting, &default, &chosen).unwrap();
        assert_eq!(load(&setting, &default), chosen);
        assert_eq!(fs::read_dir(&chosen).unwrap().count(), 0);
        save(&setting, &default, &default).unwrap();
        assert_eq!(load(&setting, &default), default);
        assert!(!setting.exists());
        // A file is not a folder: refused, and the earlier choice is kept.
        fs::write(base.join("file"), "").unwrap();
        assert!(save(&setting, &default, &base.join("file")).is_err());
        assert_eq!(load(&setting, &default), default);
        fs::remove_dir_all(base).unwrap();
    }
}
