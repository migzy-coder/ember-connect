use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize)]
pub struct ScreenshotEntry {
    pub path: PathBuf,
    pub name: String,
    pub thumb: Option<String>,
}

pub fn screenshots_dirs() -> Vec<PathBuf> {
    let mut dirs_list = Vec::new();
    if let Some(pics) = dirs::picture_dir() {
        let s = pics.join("Screenshots");
        if s.is_dir() {
            dirs_list.push(s);
        }
    }
    if let Ok(od) = std::env::var("OneDrive") {
        let s = PathBuf::from(od).join("Pictures").join("Screenshots");
        if s.is_dir() && !dirs_list.contains(&s) {
            dirs_list.push(s);
        }
    }
    if let Ok(odc) = std::env::var("OneDriveCommercial") {
        let s = PathBuf::from(odc).join("Pictures").join("Screenshots");
        if s.is_dir() && !dirs_list.contains(&s) {
            dirs_list.push(s);
        }
    }
    dirs_list
}

fn is_image(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|e| e.to_str()).map(|s| s.to_lowercase()).as_deref(),
        Some("png" | "jpg" | "jpeg" | "webp" | "bmp")
    )
}

fn make_entry(path: &Path) -> Option<ScreenshotEntry> {
    if !is_image(path) || !path.is_file() {
        return None;
    }
    let bytes = fs::read(path).ok()?;
    if bytes.is_empty() || bytes.len() > 15_000_000 {
        return None;
    }
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("png").to_lowercase();
    let mime = if ext == "jpg" || ext == "jpeg" { "image/jpeg" } else if ext == "webp" { "image/webp" } else { "image/png" };
    let thumb = if bytes.len() <= 2_000_000 {
        Some(format!("data:{mime};base64,{}", crate::notch::base64_encode(&bytes)))
    } else {
        None
    };
    Some(ScreenshotEntry {
        path: path.to_path_buf(),
        name: path.file_name().and_then(|n| n.to_str()).unwrap_or("Screenshot").to_string(),
        thumb,
    })
}

fn wait_until_written(path: &Path) -> bool {
    let mut prev_len = None;
    for _ in 0..10 {
        if let Ok(meta) = fs::metadata(path) {
            let len = meta.len();
            if len > 0 && prev_len == Some(len) && fs::File::open(path).is_ok() {
                return true;
            }
            prev_len = Some(len);
        }
        thread::sleep(Duration::from_millis(180));
    }
    false
}

pub fn spawn(app: AppHandle) {
    thread::spawn(move || {
        let dirs_list = screenshots_dirs();
        if dirs_list.is_empty() {
            return;
        }
        // Populate initial latest 4 without peeking.
        let mut initial: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
        for dir in &dirs_list {
            if let Ok(rd) = fs::read_dir(dir) {
                for ent in rd.flatten() {
                    let p = ent.path();
                    if is_image(&p) {
                        if let Ok(m) = ent.metadata() {
                            if let Ok(t) = m.modified() {
                                initial.push((t, p));
                            }
                        }
                    }
                }
            }
        }
        initial.sort_by(|a, b| b.0.cmp(&a.0));
        {
            let state = app.state::<crate::notch::Notch>();
            let mut data = state.0.lock().unwrap();
            for (_, p) in initial.into_iter().take(4) {
                if let Some(entry) = make_entry(&p) {
                    data.screenshots.push(entry);
                }
            }
        }
        crate::notch::emit_state(&app);

        let (tx, rx) = std::sync::mpsc::channel::<notify::Result<Event>>();
        let Ok(mut watcher) = RecommendedWatcher::new(tx, notify::Config::default()) else {
            return;
        };
        for dir in &dirs_list {
            let _ = watcher.watch(dir, RecursiveMode::NonRecursive);
        }

        for res in rx {
            let Ok(ev) = res else { continue };
            if !matches!(ev.kind, EventKind::Create(_) | EventKind::Modify(_)) {
                continue;
            }
            for path in ev.paths {
                if !is_image(&path) || !wait_until_written(&path) {
                    continue;
                }
                let Some(entry) = make_entry(&path) else { continue };
                let state = app.state::<crate::notch::Notch>();
                {
                    let mut data = state.0.lock().unwrap();
                    if data.screenshots.iter().any(|s| s.path == entry.path) {
                        continue;
                    }
                    data.screenshots.insert(0, entry.clone());
                    data.screenshots.truncate(4);
                }
                crate::notch::emit_state(&app);
                let _ = app.emit_to("notch", "ember:notch-screenshot", entry);
            }
        }
    });
}
