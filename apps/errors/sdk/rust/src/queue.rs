use std::fs;
use std::path::{Path, PathBuf};

const MAX_QUEUED: usize = 20;

pub(crate) fn dir(state_dir: &Path) -> PathBuf {
    state_dir.join("reports")
}

/// Queued event files, oldest first. Names are `<unix ms>-<event id>.json`.
pub(crate) fn files(state_dir: &Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(dir(state_dir)) else {
        return Vec::new();
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    files.sort();
    files
}

pub(crate) fn event_id(file: &Path) -> Option<String> {
    let stem = file.file_stem()?.to_str()?;
    let (_, id) = stem.split_once('-')?;
    Some(id.to_string())
}

/// Writes an event for the next start. Used by the panic hook, so it never touches the network.
pub(crate) fn write(state_dir: &Path, timestamp: u64, id: &str, body: &str) -> bool {
    let dir = dir(state_dir);
    if fs::create_dir_all(&dir).is_err() || files(state_dir).len() >= MAX_QUEUED {
        return false;
    }
    let path = dir.join(format!("{timestamp:013}-{id}.json"));
    let temp = path.with_extension("tmp");
    // Write, then rename: a crash in the middle leaves no half file to send.
    fs::write(&temp, body).is_ok() && fs::rename(&temp, &path).is_ok()
}

pub(crate) fn clear(state_dir: &Path) {
    for file in files(state_dir) {
        let _ = fs::remove_file(file);
    }
}
