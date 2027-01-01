use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MusicInfo {
    pub title: String,
    pub artist: String,
    pub playing: bool,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub art: Option<String>,
}

#[cfg(target_os = "windows")]
mod win {
    use super::MusicInfo;
    use std::{thread, time::Duration};
    use tauri::{AppHandle, Emitter};
    use windows::{
        Media::Control::{
            GlobalSystemMediaTransportControlsSession,
            GlobalSystemMediaTransportControlsSessionManager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus,
        },
        Storage::Streams::{Buffer, InputStreamOptions},
    };

    fn pick_session(
        mgr: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        if let Ok(list) = mgr.GetSessions() {
            let count = list.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(s) = list.GetAt(i) {
                    if let Ok(id) = s.SourceAppUserModelId() {
                        if id.to_string_lossy().to_lowercase().contains("spotify") {
                            return Some(s);
                        }
                    }
                }
            }
            if let Ok(cur) = mgr.GetCurrentSession() {
                return Some(cur);
            }
            if count > 0 {
                return list.GetAt(0).ok();
            }
        }
        mgr.GetCurrentSession().ok()
    }

    fn read_thumbnail(session: &GlobalSystemMediaTransportControlsSession) -> Option<String> {
        let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
        let thumb_ref = props.Thumbnail().ok()?;
        let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
        let size = stream.Size().ok()? as u32;
        if size == 0 || size > 1_500_000 {
            return None;
        }
        let buf = Buffer::Create(size).ok()?;
        let read_buf = stream.ReadAsync(&buf, size, InputStreamOptions::None).ok()?.get().ok()?;
        let len = read_buf.Length().ok()? as usize;
        if len == 0 {
            return None;
        }
        let mut bytes = vec![0u8; len];
        let reader = windows::Storage::Streams::DataReader::FromBuffer(&read_buf).ok()?;
        reader.ReadBytes(&mut bytes).ok()?;
        Some(format!("data:image/png;base64,{}", crate::notch::base64_encode(&bytes)))
    }

    fn snapshot() -> Option<MusicInfo> {
        let mgr = GlobalSystemMediaTransportControlsSessionManager::RequestAsync().ok()?.get().ok()?;
        let session = pick_session(&mgr)?;
        let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
        let title = props.Title().ok()?.to_string_lossy();
        if title.trim().is_empty() {
            return None;
        }
        let artist = props.Artist().ok().map(|a| a.to_string_lossy()).unwrap_or_default();
        let playing = session
            .GetPlaybackInfo()
            .ok()
            .and_then(|p| p.PlaybackStatus().ok())
            .map(|s| s == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
            .unwrap_or(false);
        let (position_ms, duration_ms) = session
            .GetTimelineProperties()
            .ok()
            .map(|t| {
                let pos = t.Position().map(|d| (d.Duration.max(0) / 10_000) as u64).unwrap_or(0);
                let end = t.EndTime().map(|d| (d.Duration.max(0) / 10_000) as u64).unwrap_or(0);
                (pos, end)
            })
            .unwrap_or((0, 0));
        let art = read_thumbnail(&session);
        Some(MusicInfo {
            title,
            artist,
            playing,
            position_ms,
            duration_ms,
            art,
        })
    }

    pub fn spawn(app: AppHandle) {
        thread::spawn(move || {
            let mut last: Option<MusicInfo> = None;
            loop {
                thread::sleep(Duration::from_millis(1100));
                let cur = snapshot();
                if cur != last {
                    last = cur.clone();
                    let _ = app.emit_to("notch", "ember:notch-music", cur);
                }
            }
        });
    }

    pub fn control(action: &str) {
        let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() else { return };
        let Ok(mgr) = op.get() else { return };
        let Some(session) = pick_session(&mgr) else { return };
        match action {
            "media-toggle" => { let _ = session.TryTogglePlayPauseAsync(); }
            "media-next" => { let _ = session.TrySkipNextAsync(); }
            "media-prev" => { let _ = session.TrySkipPreviousAsync(); }
            _ => {}
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod win {
    use tauri::AppHandle;
    pub fn spawn(_app: AppHandle) {}
    pub fn control(_action: &str) {}
}

pub fn spawn(app: AppHandle) {
    win::spawn(app);
}

pub fn control(action: &str) {
    win::control(action);
}
