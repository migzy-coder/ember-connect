use serde::Serialize;
use serde_json::Value;
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::Duration,
};
use tauri::{
    AppHandle, DragDropEvent, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
};

const SMALL: (f64, f64) = (200.0, 34.0);
const BIG: (f64, f64) = (500.0, 270.0);

#[derive(Default, Clone, Serialize)]
pub struct Data {
    clips: Vec<String>,
    files: Vec<PathBuf>,
    watching: bool,
    catches_seq: u64,
    #[serde(skip)]
    catches: Value,
    alert_seq: u64,
    alert_title: String,
    alert_items: Vec<String>,
    // Sent separately, so the 700 ms poll stays small.
    #[serde(skip)]
    media: Media,
    #[serde(skip)]
    last_seen: String,
}

#[derive(Default, Clone, Serialize)]
pub struct Media {
    photo: Option<String>,
    audio: Option<String>,
}

pub struct Notch(pub Mutex<Data>, pub Arc<AtomicBool>);

impl Default for Notch {
    fn default() -> Self {
        Self(Mutex::new(Data::default()), Arc::new(AtomicBool::new(true)))
    }
}

fn resize(window: &WebviewWindow, expanded: bool) {
    let (w, h) = if expanded { BIG } else { SMALL };
    let _ = window.set_size(LogicalSize::new(w, h));
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    if let Some(monitor) = monitor {
        let x = monitor.position().x
            + ((monitor.size().width as f64 - w * monitor.scale_factor()) / 2.0) as i32;
        let _ = window.set_position(PhysicalPosition::new(x, monitor.position().y));
    }
}

#[cfg(target_os = "windows")]
fn is_foreground_fullscreen() -> bool {
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct RECT {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }
    #[repr(C)]
    struct MONITORINFO {
        cb_size: u32,
        rc_monitor: RECT,
        rc_work: RECT,
        dw_flags: u32,
    }
    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> isize;
        fn GetWindowThreadProcessId(hwnd: isize, lpdw_process_id: *mut u32) -> u32;
        fn GetWindowRect(hwnd: isize, lp_rect: *mut RECT) -> i32;
        fn MonitorFromWindow(hwnd: isize, dw_flags: u32) -> isize;
        fn GetMonitorInfoW(hmonitor: isize, lpmi: *mut MONITORINFO) -> i32;
    }

    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd == 0 {
            return false;
        }
        let mut fg_pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut fg_pid);
        if fg_pid == std::process::id() {
            return false;
        }
        let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return false;
        }
        let mon = MonitorFromWindow(hwnd, 2);
        if mon == 0 {
            return false;
        }
        let mut mi = MONITORINFO {
            cb_size: std::mem::size_of::<MONITORINFO>() as u32,
            rc_monitor: RECT { left: 0, top: 0, right: 0, bottom: 0 },
            rc_work: RECT { left: 0, top: 0, right: 0, bottom: 0 },
            dw_flags: 0,
        };
        if GetMonitorInfoW(mon, &mut mi) == 0 {
            return false;
        }
        rect.left <= mi.rc_monitor.left
            && rect.top <= mi.rc_monitor.top
            && rect.right >= mi.rc_monitor.right
            && rect.bottom >= mi.rc_monitor.bottom
    }
}

#[cfg(not(target_os = "windows"))]
fn is_foreground_fullscreen() -> bool {
    false
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(app, "notch", WebviewUrl::App("notch.html".into()))
        .title("Ember notch")
        .inner_size(SMALL.0, SMALL.1)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .build()?;
    resize(&window, false);
    watch_clipboard(app.clone());
    watch_fullscreen(app.clone());
    Ok(())
}

fn watch_fullscreen(app: AppHandle) {
    let enabled = app.state::<Notch>().1.clone();
    thread::spawn(move || {
        let mut hidden_for_fs = false;
        loop {
            thread::sleep(Duration::from_millis(900));
            if !enabled.load(Ordering::Relaxed) {
                continue;
            }
            let fs = is_foreground_fullscreen();
            if fs && !hidden_for_fs {
                if let Some(w) = app.get_webview_window("notch") {
                    let _ = w.hide();
                }
                hidden_for_fs = true;
            } else if !fs && hidden_for_fs {
                if let Some(w) = app.get_webview_window("notch") {
                    let _ = w.show();
                }
                hidden_for_fs = false;
            }
        }
    });
}

// History stays in memory only: it is never written to disk or synced.
fn watch_clipboard(app: AppHandle) {
    thread::spawn(move || {
        let Ok(mut clipboard) = arboard::Clipboard::new() else { return };
        loop {
            thread::sleep(Duration::from_millis(600));
            let state = app.state::<Notch>();
            if !state.0.lock().unwrap().watching {
                continue;
            }
            let Ok(text) = clipboard.get_text() else { continue };
            let mut data = state.0.lock().unwrap();
            if !data.watching || text.trim().is_empty() || text.len() > 20_000 || text == data.last_seen {
                continue;
            }
            data.last_seen = text.clone();
            data.clips.retain(|c| c != &text);
            data.clips.insert(0, text);
            data.clips.truncate(20);
        }
    });
}

pub fn set_enabled(app: &AppHandle, enabled: bool) {
    let state = app.state::<Notch>();
    state.1.store(enabled, Ordering::Relaxed);
    if let Some(w) = app.get_webview_window("notch") {
        if enabled {
            let _ = w.show();
        } else {
            let _ = w.hide();
        }
    }
}

pub fn alert(app: &AppHandle, payload: &str) {
    let Ok(value) = serde_json::from_str::<Value>(payload) else { return };
    let state = app.state::<Notch>();
    if !state.1.load(Ordering::Relaxed) {
        return;
    }
    let mut data = state.0.lock().unwrap();
    data.alert_seq += 1;
    data.alert_title = value["title"].as_str().unwrap_or("Ember").to_string();
    data.alert_items = value["items"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).take(4).collect())
        .unwrap_or_default();
    data.media = Media {
        photo: value["photo"].as_str().filter(|v| v.starts_with("data:image/")).map(String::from),
        audio: value["audio"].as_str().filter(|v| v.starts_with("data:audio/")).map(String::from),
    };
}

pub fn set_catches(app: &AppHandle, payload: &str) {
    let Ok(value) = serde_json::from_str::<Value>(payload) else { return };
    let state = app.state::<Notch>();
    let mut data = state.0.lock().unwrap();
    data.catches = value;
    data.catches_seq += 1;
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != "notch" {
        return;
    }
    match event {
        WindowEvent::DragDrop(DragDropEvent::Enter { .. }) => {
            if let Some(w) = window.app_handle().get_webview_window("notch") {
                resize(&w, true);
            }
        }
        WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
            let state = window.state::<Notch>();
            let mut data = state.0.lock().unwrap();
            for path in paths {
                data.files.retain(|f| f != path);
                data.files.insert(0, path.clone());
            }
            data.files.truncate(12);
        }
        WindowEvent::CloseRequested { api, .. } => api.prevent_close(),
        _ => {}
    }
}

#[tauri::command]
pub fn notch_state(window: WebviewWindow, state: State<Notch>) -> Result<Data, String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    Ok(state.0.lock().unwrap().clone())
}

#[tauri::command]
pub fn notch_media(window: WebviewWindow, state: State<Notch>) -> Result<Media, String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    Ok(state.0.lock().unwrap().media.clone())
}

#[tauri::command]
pub fn notch_catches(window: WebviewWindow, state: State<Notch>) -> Result<Value, String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    Ok(state.0.lock().unwrap().catches.clone())
}

#[tauri::command]
pub fn notch_expand(window: WebviewWindow, expanded: bool) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    resize(&window, expanded);
    Ok(())
}

#[tauri::command]
pub fn notch_action(
    window: WebviewWindow,
    app: AppHandle,
    state: State<Notch>,
    action: String,
    index: usize,
) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let mut data = state.0.lock().unwrap();
    match action.as_str() {
        "watch" => {
            data.watching = !data.watching;
            // Ignore whatever was copied while capture was off.
            if data.watching {
                data.last_seen = arboard::Clipboard::new()
                    .and_then(|mut c| c.get_text())
                    .unwrap_or_default();
            }
        }
        "clear" => data.clips.clear(),
        "copy" => {
            let text = data.clips.get(index).cloned().ok_or("Item not found")?;
            data.last_seen = text.clone();
            arboard::Clipboard::new()
                .and_then(|mut c| c.set_text(text))
                .map_err(|e| e.to_string())?;
        }
        // Shows the file in its folder, so a dropped program is never run from the tray.
        "reveal" => {
            let path = data.files.get(index).ok_or("File not found")?;
            open::that_detached(path.parent().ok_or("No folder")?).map_err(|e| e.to_string())?;
        }
        "remove" => {
            if index < data.files.len() {
                data.files.remove(index);
            }
        }
        "open-main" => {
            drop(data);
            crate::show_main_window(&app);
        }
        _ => return Err("Unknown action".into()),
    }
    Ok(())
}
