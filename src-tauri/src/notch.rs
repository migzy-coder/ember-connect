use serde::Serialize;
use serde_json::{json, Value};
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
    AppHandle, DragDropEvent, Emitter, Manager, PhysicalPosition, State, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
};

const SMALL: (f64, f64) = (200.0, 34.0);
const PEEK: (f64, f64) = (360.0, 76.0);
const BIG: (f64, f64) = (620.0, 340.0);
const WIN_SIZE: (f64, f64) = (660.0, 380.0);

#[derive(Clone, Serialize)]
pub struct ClipEntry {
    kind: String, // "text" | "image"
    text: Option<String>,
    image: Option<String>, // data:image/bmp;base64,...
    #[serde(skip)]
    rgba: Option<(usize, usize, Vec<u8>)>,
}

#[derive(Clone, Serialize)]
pub struct Data {
    clips: Vec<ClipEntry>,
    files: Vec<PathBuf>,
    pub screenshots: Vec<crate::screenshots::ScreenshotEntry>,
    watching: bool,
    catches_seq: u64,
    #[serde(skip)]
    catches: Value,
    alert_seq: u64,
    alert_title: String,
    alert_items: Vec<String>,
    alert_note_id: Option<String>,
    alert_join_url: Option<String>,
    // Sent separately, so the 700 ms poll stays small.
    #[serde(skip)]
    media: Media,
    #[serde(skip)]
    last_seen: String,
    #[serde(skip)]
    last_img_sig: (usize, usize, usize),
    #[serde(skip)]
    x_offset: Option<i32>,
}

impl Default for Data {
    fn default() -> Self {
        Self {
            clips: Vec::new(),
            files: Vec::new(),
            screenshots: Vec::new(),
            watching: true,
            catches_seq: 0,
            catches: Value::Null,
            alert_seq: 0,
            alert_title: String::new(),
            alert_items: Vec::new(),
            alert_note_id: None,
            alert_join_url: None,
            media: Media::default(),
            last_seen: String::new(),
            last_img_sig: (0, 0, 0),
            x_offset: None,
        }
    }
}

fn clipboard_pref_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("clipboard-watching.txt"))
}

fn load_clipboard_watching(app: &AppHandle) -> bool {
    let Some(path) = clipboard_pref_path(app) else { return true };
    match std::fs::read_to_string(path) {
        Ok(s) => s.trim() != "0",
        Err(_) => true,
    }
}

fn save_clipboard_watching(app: &AppHandle, watching: bool) {
    let Some(path) = clipboard_pref_path(app) else { return };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(path, if watching { "1" } else { "0" });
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

fn encode_bmp_data_url(width: usize, height: usize, rgba: &[u8]) -> Option<String> {
    if width == 0 || height == 0 || rgba.len() < width * height * 4 {
        return None;
    }
    let row_bytes = width * 4;
    let pixel_size = (row_bytes * height) as u32;
    let file_size = 54u32 + pixel_size;
    let mut bmp = Vec::with_capacity(file_size as usize);
    bmp.extend_from_slice(b"BM");
    bmp.extend_from_slice(&file_size.to_le_bytes());
    bmp.extend_from_slice(&0u32.to_le_bytes());
    bmp.extend_from_slice(&54u32.to_le_bytes());
    bmp.extend_from_slice(&40u32.to_le_bytes());
    bmp.extend_from_slice(&(width as i32).to_le_bytes());
    bmp.extend_from_slice(&(-(height as i32)).to_le_bytes()); // top-down
    bmp.extend_from_slice(&1u16.to_le_bytes());
    bmp.extend_from_slice(&32u16.to_le_bytes());
    bmp.extend_from_slice(&0u32.to_le_bytes());
    bmp.extend_from_slice(&pixel_size.to_le_bytes());
    bmp.extend_from_slice(&[0u8; 16]);
    for px in rgba.chunks_exact(4).take(width * height) {
        bmp.extend_from_slice(&[px[2], px[1], px[0], px[3]]); // BGRA
    }
    Some(format!("data:image/bmp;base64,{}", base64_encode(&bmp)))
}

pub fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}

// Moves and resizes in one step, so the pill never shows off-centre in between.
#[cfg(target_os = "windows")]
fn place(window: &WebviewWindow, x: i32, y: i32, w: i32, h: i32) {
    #[link(name = "user32")]
    extern "system" {
        fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
    }
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            SetWindowPos(hwnd.0 as isize, 0, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn place(window: &WebviewWindow, x: i32, y: i32, w: i32, h: i32) {
    let _ = window.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

#[cfg(target_os = "windows")]
fn apply_region(window: &WebviewWindow, mode: &str, scale: f64) {
    #[link(name = "gdi32")]
    extern "system" {
        fn CreateRoundRectRgn(x1: i32, y1: i32, x2: i32, y2: i32, w: i32, h: i32) -> isize;
    }
    #[link(name = "user32")]
    extern "system" {
        fn SetWindowRgn(hwnd: isize, hrgn: isize, redraw: i32) -> i32;
    }
    let (vis_w, vis_h, rad) = match mode {
        "open" => (BIG.0 + 32.0, BIG.1 + 32.0, 26.0),
        "peek" => (PEEK.0 + 28.0, PEEK.1 + 28.0, 22.0),
        _ => (SMALL.0, SMALL.1, 18.0),
    };
    let win_phys_w = (WIN_SIZE.0 * scale).round() as i32;
    let phys_w = (vis_w * scale).round() as i32;
    let phys_h = (vis_h * scale).round() as i32;
    let r = (rad * scale).round() as i32;
    let left = ((win_phys_w - phys_w) / 2).max(0);
    let right = left + phys_w;
    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            // Negative top keeps y=0 flat while rounding bottom corners.
            let hrgn = CreateRoundRectRgn(left, -r, right, phys_h, r * 2, r * 2);
            if hrgn != 0 {
                SetWindowRgn(hwnd.0 as isize, hrgn, 1);
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn apply_region(_window: &WebviewWindow, _mode: &str, _scale: f64) {}

fn position_window(window: &WebviewWindow, mode: &str, x_offset: Option<i32>) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    if let Some(monitor) = monitor {
        let scale = monitor.scale_factor();
        let mon_x = monitor.position().x;
        let mon_w = monitor.size().width as i32;
        let phys_w = (WIN_SIZE.0 * scale).round() as i32;
        let phys_h = (WIN_SIZE.1 * scale).round() as i32;
        let centered_x = mon_x + ((mon_w - phys_w) / 2);
        let target_x = match x_offset {
            Some(off) => {
                let small_phys = (SMALL.0 * scale).round() as i32;
                let max_off = ((mon_w - small_phys) / 2).max(0);
                (centered_x + off.clamp(-max_off, max_off)).clamp(
                    mon_x - ((phys_w - small_phys) / 2),
                    mon_x + mon_w - phys_w + ((phys_w - small_phys) / 2),
                )
            }
            None => centered_x,
        };
        place(window, target_x, monitor.position().y, phys_w, phys_h);
        apply_region(window, mode, scale);
    }
}

pub fn emit_state(app: &AppHandle) {
    let state = app.state::<Notch>();
    let snapshot = state.0.lock().unwrap().clone();
    let _ = app.emit_to("notch", "ember:notch-state", snapshot);
}

#[cfg(target_os = "windows")]
fn is_clipboard_excluded() -> bool {
    #[link(name = "user32")]
    extern "system" {
        fn RegisterClipboardFormatW(lpsz_format: *const u16) -> u32;
        fn IsClipboardFormatAvailable(format: u32) -> i32;
        fn OpenClipboard(h_wnd_new_owner: isize) -> i32;
        fn GetClipboardData(u_format: u32) -> isize;
        fn CloseClipboard() -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GlobalLock(h_mem: isize) -> *const u32;
        fn GlobalUnlock(h_mem: isize) -> i32;
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe {
        let excl_name = to_wide("ExcludeClipboardContentFromMonitorProcessing");
        let excl_fmt = RegisterClipboardFormatW(excl_name.as_ptr());
        if excl_fmt != 0 && IsClipboardFormatAvailable(excl_fmt) != 0 {
            return true;
        }
        let hist_name = to_wide("CanIncludeInClipboardHistory");
        let hist_fmt = RegisterClipboardFormatW(hist_name.as_ptr());
        if hist_fmt != 0 && IsClipboardFormatAvailable(hist_fmt) != 0 && OpenClipboard(0) != 0 {
            let mut blocked = false;
            let handle = GetClipboardData(hist_fmt);
            if handle != 0 {
                let ptr = GlobalLock(handle);
                if !ptr.is_null() {
                    if *ptr == 0 {
                        blocked = true;
                    }
                    GlobalUnlock(handle);
                }
            }
            CloseClipboard();
            if blocked {
                return true;
            }
        }
    }
    false
}

#[cfg(not(target_os = "windows"))]
fn is_clipboard_excluded() -> bool {
    false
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
        .inner_size(WIN_SIZE.0, WIN_SIZE.1)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .build()?;
    position_window(&window, "compact", None);
    {
        let initial_watch = load_clipboard_watching(app);
        let state = app.state::<Notch>();
        let mut data = state.0.lock().unwrap();
        data.watching = initial_watch;
        if initial_watch {
            data.last_seen = arboard::Clipboard::new()
                .and_then(|mut c| c.get_text())
                .unwrap_or_default();
        }
    }
    watch_clipboard(app.clone());
    watch_fullscreen(app.clone());
    crate::media::spawn(app.clone());
    crate::screenshots::spawn(app.clone());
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
            if is_clipboard_excluded() {
                continue;
            }
            if let Ok(text) = clipboard.get_text() {
                let mut data = state.0.lock().unwrap();
                if data.watching && !text.trim().is_empty() && text.len() <= 20_000 && text != data.last_seen {
                    data.last_seen = text.clone();
                    data.clips.retain(|c| c.text.as_deref() != Some(text.as_str()));
                    data.clips.insert(0, ClipEntry {
                        kind: "text".into(),
                        text: Some(text),
                        image: None,
                        rgba: None,
                    });
                    data.clips.truncate(20);
                    drop(data);
                    emit_state(&app);
                }
                continue;
            }
            if let Ok(img) = clipboard.get_image() {
                let sig = (img.width, img.height, img.bytes.len());
                let mut data = state.0.lock().unwrap();
                if data.watching && sig != data.last_img_sig && img.bytes.len() <= 8_000_000 {
                    if let Some(data_url) = encode_bmp_data_url(img.width, img.height, &img.bytes) {
                        data.last_img_sig = sig;
                        data.clips.insert(0, ClipEntry {
                            kind: "image".into(),
                            text: Some(format!("Image ({}×{})", img.width, img.height)),
                            image: Some(data_url),
                            rgba: Some((img.width, img.height, img.bytes.into_owned())),
                        });
                        let mut images = 0;
                        data.clips.retain(|c| {
                            if c.kind == "image" { images += 1; }
                            c.kind != "image" || images <= 3
                        });
                        data.clips.truncate(20);
                        drop(data);
                        emit_state(&app);
                    }
                }
            }
        }
    });
}

pub fn set_enabled(app: &AppHandle, enabled: bool) {
    let state = app.state::<Notch>();
    // Only act on a real change. Echoing the same value back looped forever.
    if state.1.swap(enabled, Ordering::Relaxed) == enabled {
        return;
    }
    if let Some(w) = app.get_webview_window("notch") {
        if enabled {
            let _ = w.show();
        } else {
            let _ = w.hide();
        }
    }
    let _ = app.emit_to("main", "ember:notch-toggled", json!({ "enabled": enabled }));
}

pub fn toggle_enabled(app: &AppHandle) -> bool {
    let next = !app.state::<Notch>().1.load(Ordering::Relaxed);
    set_enabled(app, next);
    next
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
    data.alert_note_id = value["noteId"].as_str().map(String::from);
    data.alert_join_url = value["joinUrl"].as_str().filter(|u| u.starts_with("https://")).map(String::from);
    data.media = Media {
        photo: value["photo"].as_str().filter(|v| v.starts_with("data:image/")).map(String::from),
        audio: value["audio"].as_str().filter(|v| v.starts_with("data:audio/")).map(String::from),
    };
    drop(data);
    emit_state(app);
}

pub fn set_catches(app: &AppHandle, payload: &str) {
    let Ok(value) = serde_json::from_str::<Value>(payload) else { return };
    let state = app.state::<Notch>();
    let mut data = state.0.lock().unwrap();
    data.catches = value;
    data.catches_seq += 1;
    drop(data);
    emit_state(app);
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != "notch" {
        return;
    }
    match event {
        WindowEvent::DragDrop(DragDropEvent::Enter { .. }) => {
            if let Some(w) = window.app_handle().get_webview_window("notch") {
                if let Some(m) = w.current_monitor().ok().flatten().or_else(|| w.primary_monitor().ok().flatten()) {
                    apply_region(&w, "open", m.scale_factor());
                }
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
            drop(data);
            emit_state(window.app_handle());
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
pub fn notch_expand(window: WebviewWindow, state: State<Notch>, expanded: bool, mode: Option<String>) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let resolved = mode.as_deref().unwrap_or(if expanded { "open" } else { "compact" });
    if let Some(m) = window.current_monitor().ok().flatten().or_else(|| w_primary(&window)) {
        apply_region(&window, resolved, m.scale_factor());
    }
    let _ = state;
    Ok(())
}

fn w_primary(window: &WebviewWindow) -> Option<tauri::Monitor> {
    window.primary_monitor().ok().flatten()
}

#[tauri::command]
pub fn notch_move(window: WebviewWindow, state: State<Notch>, dx: i32, expanded: bool, mode: Option<String>) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())
        .ok_or("No monitor")?;
    let scale = monitor.scale_factor();
    let phys_dx = (dx as f64 * scale).round() as i32;
    let mut data = state.0.lock().unwrap();
    let next_off = data.x_offset.unwrap_or(0) + phys_dx;
    let max_off = ((monitor.size().width as f64 - SMALL.0 * scale) / 2.0) as i32;
    let clamped = next_off.clamp(-max_off, max_off);
    data.x_offset = Some(clamped);
    drop(data);
    let resolved = mode.as_deref().unwrap_or(if expanded { "open" } else { "compact" });
    position_window(&window, resolved, Some(clamped));
    Ok(())
}

#[tauri::command]
pub fn notch_focus(window: WebviewWindow, focus: bool) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let _ = window.set_focusable(focus);
    if focus {
        let _ = window.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub fn notch_catch_action(
    window: WebviewWindow,
    app: AppHandle,
    kind: String,
    id: Option<String>,
    text: Option<String>,
) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let payload = json!({ "kind": kind, "id": id, "text": text });
    let _ = app.emit_to("main", "ember:notch-action", payload);
    Ok(())
}

#[tauri::command]
pub fn notch_drag_file(window: WebviewWindow, state: State<Notch>, index: usize) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let path = {
        let data = state.0.lock().unwrap();
        data.files.get(index).cloned().ok_or("File not found")?
    };
    let icon = include_bytes!("../icons/32x32.png").to_vec();
    let item = drag::DragItem::Files(vec![path]);
    let image = drag::Image::Raw(icon);
    let options = drag::Options {
        mode: drag::DragMode::Copy,
        ..Default::default()
    };
    drag::start_drag(&window, item, image, |_, _| {}, options).map_err(|e| format!("{e:?}"))?;
    Ok(())
}

#[tauri::command]
pub fn notch_drag_screenshot(window: WebviewWindow, state: State<Notch>, index: usize) -> Result<(), String> {
    if window.label() != "notch" {
        return Err("Forbidden".into());
    }
    let path = {
        let data = state.0.lock().unwrap();
        data.screenshots.get(index).map(|s| s.path.clone()).ok_or("Screenshot not found")?
    };
    let icon = include_bytes!("../icons/32x32.png").to_vec();
    let item = drag::DragItem::Files(vec![path]);
    let image = drag::Image::Raw(icon);
    let options = drag::Options {
        mode: drag::DragMode::Copy,
        ..Default::default()
    };
    drag::start_drag(&window, item, image, |_, _| {}, options).map_err(|e| format!("{e:?}"))?;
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
            save_clipboard_watching(&app, data.watching);
            // Ignore whatever was copied while capture was off.
            if data.watching {
                data.last_seen = arboard::Clipboard::new()
                    .and_then(|mut c| c.get_text())
                    .unwrap_or_default();
            }
        }
        "clear" => data.clips.clear(),
        "delete-clip" => {
            if index < data.clips.len() {
                data.clips.remove(index);
            }
        }
        "clear-files" => data.files.clear(),
        "open-url" => {
            let url = data.alert_join_url.clone().ok_or("No meeting link")?;
            if url.starts_with("https://") {
                open::that_detached(url).map_err(|e| e.to_string())?;
            }
        }
        "copy" => {
            let entry = data.clips.get(index).cloned().ok_or("Item not found")?;
            if entry.kind == "image" {
                if let Some((w, h, bytes)) = entry.rgba {
                    data.last_img_sig = (w, h, bytes.len());
                    arboard::Clipboard::new()
                        .and_then(|mut c| {
                            c.set_image(arboard::ImageData {
                                width: w,
                                height: h,
                                bytes: bytes.into(),
                            })
                        })
                        .map_err(|e| e.to_string())?;
                }
            } else if let Some(text) = entry.text {
                data.last_seen = text.clone();
                arboard::Clipboard::new()
                    .and_then(|mut c| c.set_text(text))
                    .map_err(|e| e.to_string())?;
            }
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
            return Ok(());
        }
        "hide-notch" => {
            drop(data);
            set_enabled(&app, false);
            return Ok(());
        }
        "reveal-screenshot" => {
            let path = data.screenshots.get(index).ok_or("Screenshot not found")?.path.clone();
            open::that_detached(path).map_err(|e| e.to_string())?;
        }
        "open-screenshots" => {
            if let Some(dir) = crate::screenshots::screenshots_dirs().into_iter().next() {
                open::that_detached(dir).map_err(|e| e.to_string())?;
            }
        }
        "copy-screenshot" => {
            let path = data.screenshots.get(index).ok_or("Screenshot not found")?.path.clone();
            data.last_seen = path.to_string_lossy().to_string();
            arboard::Clipboard::new()
                .and_then(|mut c| c.set_text(path.to_string_lossy().to_string()))
                .map_err(|e| e.to_string())?;
        }
        "media-toggle" | "media-next" | "media-prev" => {
            drop(data);
            crate::media::control(action.as_str());
            return Ok(());
        }
        _ => return Err("Unknown action".into()),
    }
    drop(data);
    emit_state(&app);
    Ok(())
}
