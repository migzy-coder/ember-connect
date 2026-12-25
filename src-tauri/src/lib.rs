use serde_json::Value;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex, OnceLock,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Listener, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn position_and_size_notch(app: &tauri::AppHandle, expanded: bool) {
    let Some(notch) = app.get_webview_window("notch") else {
        return;
    };
    let width = if expanded { 460.0 } else { 180.0 };
    let height = if expanded { 320.0 } else { 34.0 };
    let _ = notch.set_size(LogicalSize::new(width, height));

    let monitor = notch
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());
    if let Some(m) = monitor {
        let scale = m.scale_factor();
        let mon_pos = m.position();
        let mon_size = m.size();
        let logical_x = mon_pos.x as f64 / scale;
        let logical_y = mon_pos.y as f64 / scale;
        let logical_w = mon_size.width as f64 / scale;
        let x = logical_x + ((logical_w - width) / 2.0).max(0.0);
        let _ = notch.set_position(LogicalPosition::new(x, logical_y));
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
        fn IsZoomed(hwnd: isize) -> i32;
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
        if IsZoomed(hwnd) != 0 {
            // Maximized normal windows leave taskbar uncovered; only true fullscreen covers rc_monitor.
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

#[cfg(target_os = "windows")]
fn play_chime_wav(volume: f32) {
    static CHIME_RAW: &[u8] = include_bytes!("../ember-chime.wav");
    static ACTIVE_BUF: OnceLock<Mutex<Vec<u8>>> = OnceLock::new();

    #[link(name = "winmm")]
    extern "system" {
        fn PlaySoundW(psz_sound: *const u8, hmod: isize, fdw_sound: u32) -> i32;
    }

    const SND_ASYNC: u32 = 0x0001;
    const SND_NODEFAULT: u32 = 0x0002;
    const SND_MEMORY: u32 = 0x0004;

    let vol = volume.clamp(0.0, 1.0);
    if vol <= 0.01 {
        return;
    }

    let mut scaled = CHIME_RAW.to_vec();
    if scaled.len() > 44 && (vol - 1.0).abs() > 0.01 {
        for chunk in scaled[44..].chunks_exact_mut(2) {
            let sample = i16::from_le_bytes([chunk[0], chunk[1]]) as f32;
            let out = (sample * vol).clamp(-32768.0, 32767.0) as i16;
            let bytes = out.to_le_bytes();
            chunk[0] = bytes[0];
            chunk[1] = bytes[1];
        }
    }

    let lock = ACTIVE_BUF.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(mut guard) = lock.lock() {
        unsafe {
            PlaySoundW(std::ptr::null(), 0, 0);
        }
        *guard = scaled;
        unsafe {
            PlaySoundW(guard.as_ptr(), 0, SND_MEMORY | SND_ASYNC | SND_NODEFAULT);
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn play_chime_wav(_volume: f32) {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    std::env::set_var(
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows",
    );

    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            if std::env::args().any(|arg| arg == "--minimized") {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            let notch_enabled = Arc::new(AtomicBool::new(true));

            // Create one persistent notch window at top-center (y=0). Never close/recreate it.
            let notch_builder = WebviewWindowBuilder::new(
                app,
                "notch",
                WebviewUrl::App("notch.html".into()),
            )
            .title("Ember Notch")
            .inner_size(180.0, 34.0)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .focused(false)
            .focusable(false);
            let _ = notch_builder.build();
            position_and_size_notch(app.handle(), false);

            // Hide notch when another app goes fullscreen.
            let fs_app = app.handle().clone();
            let fs_enabled = notch_enabled.clone();
            std::thread::spawn(move || {
                let mut hidden_for_fs = false;
                loop {
                    std::thread::sleep(std::time::Duration::from_millis(900));
                    if !fs_enabled.load(Ordering::Relaxed) {
                        continue;
                    }
                    let fs = is_foreground_fullscreen();
                    if fs && !hidden_for_fs {
                        if let Some(w) = fs_app.get_webview_window("notch") {
                            let _ = w.hide();
                        }
                        hidden_for_fs = true;
                    } else if !fs && hidden_for_fs {
                        if let Some(w) = fs_app.get_webview_window("notch") {
                            let _ = w.show();
                        }
                        hidden_for_fs = false;
                    }
                }
            });

            let h_resize = app.handle().clone();
            app.listen("ember:notch-resize", move |event| {
                let expanded = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("expanded").and_then(|b| b.as_bool()))
                    .unwrap_or(false);
                position_and_size_notch(&h_resize, expanded);
            });

            let h_focus = app.handle().clone();
            app.listen("ember:notch-focus", move |event| {
                let focus = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("focus").and_then(|b| b.as_bool()))
                    .unwrap_or(false);
                if let Some(notch) = h_focus.get_webview_window("notch") {
                    let _ = notch.set_focusable(focus);
                    if focus {
                        let _ = notch.set_focus();
                    }
                }
            });

            let h_data = app.handle().clone();
            app.listen("ember:notch-data", move |event| {
                if let Some(notch) = h_data.get_webview_window("notch") {
                    let js = format!(
                        "window.dispatchEvent(new CustomEvent('ember:notch-update', {{ detail: {} }}));",
                        event.payload()
                    );
                    let _ = notch.eval(&js);
                }
            });

            let h_expand = app.handle().clone();
            let expand_enabled = notch_enabled.clone();
            app.listen("ember:notch-expand", move |event| {
                if !expand_enabled.load(Ordering::Relaxed) {
                    return;
                }
                if let Some(notch) = h_expand.get_webview_window("notch") {
                    let js = format!(
                        "window.dispatchEvent(new CustomEvent('ember:notch-auto-expand', {{ detail: {} }}));",
                        event.payload()
                    );
                    let _ = notch.eval(&js);
                }
            });

            let h_toggle_notch = app.handle().clone();
            let toggle_enabled = notch_enabled.clone();
            app.listen("ember:set-notch-enabled", move |event| {
                let enabled = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("enabled").and_then(|b| b.as_bool()))
                    .unwrap_or(true);
                toggle_enabled.store(enabled, Ordering::Relaxed);
                if let Some(notch) = h_toggle_notch.get_webview_window("notch") {
                    if enabled {
                        let _ = notch.show();
                    } else {
                        let _ = notch.hide();
                    }
                }
            });

            let h_autostart = app.handle().clone();
            app.listen("ember:set-autostart", move |event| {
                let enabled = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("enabled").and_then(|b| b.as_bool()))
                    .unwrap_or(false);
                if enabled {
                    let _ = h_autostart.autolaunch().enable();
                } else {
                    let _ = h_autostart.autolaunch().disable();
                }
            });

            let h_open = app.handle().clone();
            app.listen("ember:open-main", move |_| {
                show_main_window(&h_open);
            });

            let h_action = app.handle().clone();
            app.listen("ember:notch-action", move |event| {
                if let Some(main) = h_action.get_webview_window("main") {
                    let js = format!(
                        "window.dispatchEvent(new CustomEvent('ember:notch-action', {{ detail: {} }}));",
                        event.payload()
                    );
                    let _ = main.eval(&js);
                }
            });

            app.listen("ember:play-chime", move |event| {
                let volume = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("volume").and_then(|n| n.as_f64()))
                    .unwrap_or(0.85) as f32;
                std::thread::spawn(move || play_chime_wav(volume));
            });

            let open_item = MenuItem::with_id(app, "open", "Open Ember", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Ember", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("ember-tray")
                .menu(&menu)
                .tooltip("Ember — Reminders running in background")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            tray_builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Ember desktop app");
}
