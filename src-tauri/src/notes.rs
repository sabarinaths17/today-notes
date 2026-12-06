//! Plain-file storage: <root>/<Mode>/<YYYY>/<MMM>/<DD-MM-YY>.<ext>

use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use serde::Serialize;

const MODES: [(&str, &str); 4] = [("Notes", "md"), ("HTML", "html"), ("Code", "txt"), ("MD", "md")];
const MONTHS: [&str; 12] = [
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];
const MAX_HITS: usize = 100;

#[derive(Serialize)]
pub struct Hit {
    pub path: String,
    pub line: String,
}

/// Accepts only the app's own file layout, so the page can never reach other files.
pub fn is_note_path(rel: &str) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    let [mode, year, month, file] = parts.as_slice() else {
        return false;
    };
    let Some((_, ext)) = MODES.iter().find(|(m, _)| m == mode) else {
        return false;
    };
    let digits = |s: &str, n: usize| s.len() == n && s.bytes().all(|b| b.is_ascii_digit());
    let Some((stem, found_ext)) = file.split_once('.') else {
        return false;
    };
    let date: Vec<&str> = stem.split('-').collect();
    digits(year, 4)
        && MONTHS.contains(month)
        && found_ext == *ext
        && date.len() == 3
        && date.iter().all(|p| digits(p, 2))
}

fn resolve(root: &Path, rel: &str) -> Result<PathBuf, String> {
    if is_note_path(rel) {
        Ok(root.join(rel))
    } else {
        Err(format!("Not a note path: {rel}"))
    }
}

pub fn read(root: &Path, rel: &str) -> Result<Option<String>, String> {
    match fs::read_to_string(resolve(root, rel)?) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("Could not read {rel}: {e}")),
    }
}

/// Writes to a temporary file and renames it, so a crash never leaves half a file.
pub fn write_atomic(path: &Path, content: &str) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    let mut file = fs::File::create(&tmp)?;
    file.write_all(content.as_bytes())?;
    file.sync_all()?;
    drop(file);
    fs::rename(&tmp, path)
}

pub fn write(root: &Path, rel: &str, content: &str) -> Result<(), String> {
    write_atomic(&resolve(root, rel)?, content).map_err(|e| format!("Could not save {rel}: {e}"))
}

fn entries(dir: &Path) -> impl Iterator<Item = (String, PathBuf)> {
    fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| (e.file_name().to_string_lossy().into_owned(), e.path()))
}

pub fn list(root: &Path) -> Vec<String> {
    let mut found = Vec::new();
    for (mode, _) in MODES {
        for (year, year_dir) in entries(&root.join(mode)) {
            for (month, month_dir) in entries(&year_dir) {
                for (file, _) in entries(&month_dir) {
                    let rel = format!("{mode}/{year}/{month}/{file}");
                    if is_note_path(&rel) {
                        found.push(rel);
                    }
                }
            }
        }
    }
    found
}

pub fn search(root: &Path, query: &str) -> Vec<Hit> {
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Vec::new();
    }
    list(root)
        .into_iter()
        .filter_map(|path| {
            let text = fs::read_to_string(root.join(&path)).ok()?;
            let line = text
                .lines()
                .filter(|l| !l.trim().starts_with("<!-- block"))
                .find(|l| l.to_lowercase().contains(&needle))?
                .trim()
                .chars()
                .take(120)
                .collect();
            Some(Hit { path, line })
        })
        .take(MAX_HITS)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_the_note_layout() {
        assert!(is_note_path("Notes/2026/NOV/29-11-26.md"));
        assert!(is_note_path("HTML/2026/NOV/29-11-26.html"));
        assert!(is_note_path("Code/2026/NOV/29-11-26.txt"));
        assert!(!is_note_path("Code/2026/NOV/29-11-26.md"));
        for bad in [
            "Notes/2026/NOV/29-11-26.html",
            "Notes/2026/Nov/29-11-26.md",
            "Notes/../NOV/29-11-26.md",
            "Notes/2026/NOV/../../x.md",
            "Other/2026/NOV/29-11-26.md",
            "C:/x.md",
        ] {
            assert!(!is_note_path(bad), "{bad}");
        }
    }

    #[test]
    fn writes_reads_lists_and_searches() {
        let root = std::env::temp_dir().join(format!("todaynotes-test-{}", std::process::id()));
        let path = "Notes/2026/NOV/29-11-26.md";
        assert_eq!(read(&root, path).unwrap(), None);
        write(&root, path, "first").unwrap();
        write(&root, path, "- [ ] Buy Milk").unwrap();
        assert_eq!(read(&root, path).unwrap().as_deref(), Some("- [ ] Buy Milk"));
        assert_eq!(list(&root), vec![path.to_string()]);
        assert_eq!(search(&root, "milk")[0].line, "- [ ] Buy Milk");
        assert!(search(&root, "bread").is_empty());
        fs::remove_dir_all(root).unwrap();
    }
}
