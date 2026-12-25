use serde_json::Value;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Listener, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn open_notch_window(app: &tauri::AppHandle, payload_json: &str) {
    if let Some(existing) = app.get_webview_window("notch") {
        let _ = existing.close();
    }
    let encoded: String = payload_json
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{:02X}", b),
        })
        .collect();
    let url = WebviewUrl::App(format!("notch.html#{}", encoded).into());
    let width = 420.0;
    let height = 155.0;
    let mut builder = WebviewWindowBuilder::new(app, "notch", url)
        .title("Ember")
        .inner_size(width, height)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false);

    if let Ok(Some(monitor)) = app.primary_monitor() {
        let size = monitor.size();
        let scale = monitor.scale_factor();
        let logical_w = size.width as f64 / scale;
        let x = ((logical_w - width) / 2.0).max(0.0);
        builder = builder.position(x, 12.0);
    }
    let _ = builder.build();
}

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
            let _ = app.autolaunch().enable();
            if std::env::args().any(|arg| arg == "--minimized") {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            let handle_show = app.handle().clone();
            app.listen("ember:show-notch", move |event| {
                let raw = event.payload();
                if serde_json::from_str::<Value>(raw).is_ok() {
                    open_notch_window(&handle_show, raw);
                }
            });

            let handle_open = app.handle().clone();
            app.listen("ember:open-main", move |_| {
                if let Some(notch) = handle_open.get_webview_window("notch") {
                    let _ = notch.close();
                }
                show_main_window(&handle_open);
            });

            let handle_close = app.handle().clone();
            app.listen("ember:close-notch", move |_| {
                if let Some(notch) = handle_close.get_webview_window("notch") {
                    let _ = notch.close();
                }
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
