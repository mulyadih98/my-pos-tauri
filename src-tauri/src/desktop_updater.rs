use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

fn emit_progress(
    app: &AppHandle,
    status: &str,
    percent: i32,
    downloaded: u64,
    total: u64,
    error: Option<&str>,
) {
    let payload = serde_json::json!({
        "status": status,
        "percent": percent,
        "downloadedBytes": downloaded,
        "totalBytes": total,
        "error": error,
    });

    if let Some(window) = app.get_webview_window("main") {
        let js = format!(
            "window.dispatchEvent(new CustomEvent('mypos:update-progress', {{ detail: {} }}));",
            payload
        );
        let _ = window.eval(&js);
    }
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if cleaned.is_empty() || cleaned.starts_with('.') {
        "my-pos-update.bin".to_string()
    } else {
        cleaned
    }
}

#[tauri::command]
pub fn get_desktop_platform() -> String {
    std::env::consts::OS.to_string()
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("URL tidak valid.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| format!("Gagal membuka browser: {}", e))?;
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Gagal membuka browser: {}", e))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Gagal membuka browser: {}", e))?;
        return Ok(());
    }

    #[allow(unreachable_code)]
    Err("Platform desktop tidak didukung.".to_string())
}

fn launch_installer(dest_path: &PathBuf) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let lower = dest_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_lowercase();

        if lower.ends_with(".msi") {
            Command::new("msiexec")
                .arg("/i")
                .arg(dest_path)
                .spawn()
                .map_err(|e| format!("Gagal menjalankan installer MSI: {}", e))?;
        } else {
            Command::new(dest_path)
                .spawn()
                .map_err(|e| format!("Gagal menjalankan installer: {}", e))?;
        }
        return Ok(true);
    }

    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::PermissionsExt;
        let lower = dest_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_lowercase();

        if lower.ends_with(".appimage") {
            if let Ok(meta) = fs::metadata(dest_path) {
                let mut perms = meta.permissions();
                perms.set_mode(0o755);
                let _ = fs::set_permissions(dest_path, perms);
            }
            if let Some(parent) = dest_path.parent() {
                Command::new("xdg-open")
                    .arg(parent)
                    .spawn()
                    .map_err(|e| format!("Gagal membuka folder unduhan: {}", e))?;
            }
        } else {
            Command::new("xdg-open")
                .arg(dest_path)
                .spawn()
                .map_err(|e| format!("Gagal membuka paket installer: {}", e))?;
        }
        return Ok(false);
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(dest_path)
            .spawn()
            .map_err(|e| format!("Gagal membuka installer: {}", e))?;
        return Ok(false);
    }

    #[allow(unreachable_code)]
    Err("Platform desktop tidak didukung.".to_string())
}

#[tauri::command]
pub fn download_and_run_desktop_update(
    app: AppHandle,
    url: String,
    file_name: String,
) -> Result<(), String> {
    let trimmed = url.trim().to_string();
    if !trimmed.starts_with("https://") {
        return Err("URL download harus menggunakan HTTPS.".to_string());
    }

    let safe_name = sanitize_filename(&file_name);

    std::thread::spawn(move || {
        emit_progress(&app, "downloading", 0, 0, 0, None);

        let update_dir = std::env::temp_dir().join("my-pos-updates");
        if let Err(e) = fs::create_dir_all(&update_dir) {
            emit_progress(
                &app,
                "error",
                0,
                0,
                0,
                Some(&format!("Gagal menyiapkan folder unduhan: {}", e)),
            );
            return;
        }

        let dest_path = update_dir.join(&safe_name);

        let resp = match ureq::get(&trimmed)
            .set("User-Agent", "MY-POS-Updater/1.0")
            .call()
        {
            Ok(r) => r,
            Err(e) => {
                emit_progress(
                    &app,
                    "error",
                    0,
                    0,
                    0,
                    Some(&format!("Gagal mengunduh update: {}", e)),
                );
                return;
            }
        };

        let total_bytes: u64 = resp
            .header("Content-Length")
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(0);

        let mut file = match File::create(&dest_path) {
            Ok(f) => f,
            Err(e) => {
                emit_progress(
                    &app,
                    "error",
                    0,
                    0,
                    total_bytes,
                    Some(&format!("Gagal membuat file installer: {}", e)),
                );
                return;
            }
        };

        let mut reader = resp.into_reader();
        let mut buffer = [0u8; 32 * 1024];
        let mut downloaded: u64 = 0;
        let mut last_percent: i32 = -1;
        let mut last_emit = Instant::now();

        loop {
            match reader.read(&mut buffer) {
                Ok(0) => break,
                Ok(n) => {
                    if let Err(e) = file.write_all(&buffer[..n]) {
                        emit_progress(
                            &app,
                            "error",
                            0,
                            downloaded,
                            total_bytes,
                            Some(&format!("Gagal menulis file installer: {}", e)),
                        );
                        return;
                    }
                    downloaded += n as u64;
                    let percent = if total_bytes > 0 {
                        ((downloaded as f64 / total_bytes as f64) * 100.0).min(100.0) as i32
                    } else {
                        -1
                    };

                    if percent != last_percent || last_emit.elapsed() >= Duration::from_millis(200)
                    {
                        last_percent = percent;
                        last_emit = Instant::now();
                        emit_progress(&app, "downloading", percent, downloaded, total_bytes, None);
                    }
                }
                Err(e) => {
                    emit_progress(
                        &app,
                        "error",
                        0,
                        downloaded,
                        total_bytes,
                        Some(&format!("Koneksi terputus saat mengunduh: {}", e)),
                    );
                    return;
                }
            }
        }

        if let Err(e) = file.flush() {
            emit_progress(
                &app,
                "error",
                0,
                downloaded,
                total_bytes,
                Some(&format!("Gagal menyelesaikan penulisan file: {}", e)),
            );
            return;
        }
        drop(file);

        emit_progress(&app, "installing", 100, downloaded, total_bytes, None);

        match launch_installer(&dest_path) {
            Ok(should_exit) => {
                if should_exit {
                    std::thread::sleep(Duration::from_millis(700));
                    app.exit(0);
                }
            }
            Err(err_msg) => {
                emit_progress(&app, "error", 0, downloaded, total_bytes, Some(&err_msg));
            }
        }
    });

    Ok(())
}
