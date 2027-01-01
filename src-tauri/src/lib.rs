mod media;
mod notch;
mod screenshots;

use serde_json::Value;
use std::sync::{Mutex, OnceLock};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Listener, Manager, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

pub(crate) fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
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
        "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required",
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

            app.manage(notch::Notch::default());
            notch::create(app.handle())?;

            let handle_alert = app.handle().clone();
            app.listen_any("ember:show-notch", move |event| {
                notch::alert(&handle_alert, event.payload());
            });

            let handle_catches = app.handle().clone();
            app.listen_any("ember:catches", move |event| {
                notch::set_catches(&handle_catches, event.payload());
            });

            let handle_toggle = app.handle().clone();
            app.listen_any("ember:set-notch-enabled", move |event| {
                let enabled = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("enabled").and_then(|b| b.as_bool()))
                    .unwrap_or(true);
                notch::set_enabled(&handle_toggle, enabled);
            });

            let handle_autostart = app.handle().clone();
            app.listen_any("ember:set-autostart", move |event| {
                let enabled = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("enabled").and_then(|b| b.as_bool()))
                    .unwrap_or(false);
                if enabled {
                    let _ = handle_autostart.autolaunch().enable();
                } else {
                    let _ = handle_autostart.autolaunch().disable();
                }
            });

            app.listen_any("ember:play-chime", move |event| {
                let volume = serde_json::from_str::<Value>(event.payload())
                    .ok()
                    .and_then(|v| v.get("volume").and_then(|n| n.as_f64()))
                    .unwrap_or(0.85) as f32;
                std::thread::spawn(move || play_chime_wav(volume));
            });

            let open_item = MenuItem::with_id(app, "open", "Open Ember", true, None::<&str>)?;
            let toggle_notch_item =
                MenuItem::with_id(app, "toggle-notch", "Show / Hide Notch (Ctrl+Shift+N)", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Ember", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &toggle_notch_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("ember-tray")
                .menu(&menu)
                .tooltip("Ember — Reminders running in background")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main_window(app),
                    "toggle-notch" => {
                        notch::toggle_enabled(app);
                    }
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
        .invoke_handler(tauri::generate_handler![
            notch::notch_state,
            notch::notch_media,
            notch::notch_catches,
            notch::notch_expand,
            notch::notch_move,
            notch::notch_focus,
            notch::notch_catch_action,
            notch::notch_drag_file,
            notch::notch_drag_screenshot,
            notch::notch_action
        ])
        .on_window_event(|window, event| {
            notch::on_window_event(window, event);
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
