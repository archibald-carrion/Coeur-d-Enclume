use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

/// The ledger lives in the OS app-data dir, e.g. ~/.local/share/com.archibald.deephold/ledger.json
fn data_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("ledger.json"))
}

/// Returns the saved ledger JSON, or None on first launch.
/// Also snapshots the file to ledger.bak.json so every session starts with a backup.
#[tauri::command]
fn load_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = data_file(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let _ = fs::write(path.with_file_name("ledger.bak.json"), &raw);
    Ok(Some(raw))
}

/// Atomically writes the ledger (write temp file, then rename).
#[tauri::command]
fn save_state(app: tauri::AppHandle, json: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("refusing to save invalid JSON: {e}"))?;
    let path = data_file(&app)?;
    let tmp = path.with_file_name("ledger.json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn data_path(app: tauri::AppHandle) -> Result<String, String> {
    Ok(data_file(&app)?.display().to_string())
}

/// Copies the current ledger to a timestamped backup next to it and returns its path.
#[tauri::command]
fn write_backup(app: tauri::AppHandle) -> Result<String, String> {
    let path = data_file(&app)?;
    if !path.exists() {
        return Err("Nothing saved yet".into());
    }
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let dest = path.with_file_name(format!("ledger-backup-{secs}.json"));
    fs::copy(&path, &dest).map_err(|e| e.to_string())?;
    Ok(dest.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_state,
            data_path,
            write_backup
        ])
        .run(tauri::generate_context!())
        .expect("error while running Cœur-d'Enclume");
}
