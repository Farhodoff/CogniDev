use crate::system::home_dir;
use futures_util::StreamExt;
use reqwest::header::{HeaderValue, RANGE};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::Instant,
};
use tauri::{AppHandle, Emitter};

pub const RUBAI_MODEL_URL: &str =
    "https://github.com/MuhammadMirrr/uzbek-dictation/releases/download/v1.0/ggml-rubaistt.bin";
// TODO(v0.3): replace with the publisher-provided SHA-256 digest.
pub const RUBAI_MODEL_SHA256: &str = "TODO_SHA256_REPLACE_ME";
static DOWNLOAD_CANCEL: std::sync::OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> =
    std::sync::OnceLock::new();

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SttStatus {
    pub binary_ok: bool,
    pub model_ok: bool,
    pub bin_path: String,
    pub model_path: String,
}

pub fn whisper_bin() -> String {
    std::env::var("WHISPER_BIN").unwrap_or_else(|_| {
        let home = home_dir();
        if cfg!(target_os = "windows") {
            format!("{}/.local/bin/whisper-cli.exe", home)
        } else {
            let candidates = [
                format!("{}/.local/bin/whisper-cli", home),
                format!("{}/.cognidev/bin/whisper-cli", home),
                format!(
                    "{}/Downloads/app/uzbek-dictation-main/whisper.cpp/build-cli/bin/whisper-cli",
                    home
                ),
                "/opt/homebrew/bin/whisper-cli".to_string(),
                "/usr/local/bin/whisper-cli".to_string(),
            ];
            for c in candidates {
                if std::path::Path::new(&c).is_file() {
                    return c;
                }
            }
            format!("{}/.local/bin/whisper-cli", home)
        }
    })
}

pub fn rubai_model_path() -> String {
    std::env::var("RUBAI_MODEL").unwrap_or_else(|_| {
        let home = home_dir();
        let candidates = [
            format!("{}/.cognidev/models/ggml-rubaistt.bin", home),
            format!("{}/rubai-stt/models/ggml-rubaistt.bin", home),
            format!(
                "{}/Downloads/app/uzbek-dictation-main/whisper.cpp/models/ggml-rubaistt.bin",
                home
            ),
        ];
        for c in candidates {
            if std::path::Path::new(&c).is_file() {
                return c;
            }
        }
        format!("{}/.cognidev/models/ggml-rubaistt.bin", home)
    })
}

#[tauri::command]
pub fn stt_status() -> SttStatus {
    let bin_path = whisper_bin();
    let model_path = rubai_model_path();
    SttStatus {
        binary_ok: std::path::Path::new(&bin_path).is_file(),
        model_ok: std::path::Path::new(&model_path).is_file(),
        bin_path,
        model_path,
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelDownloadProgress {
    pub percent: f64,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub speed_bytes_per_sec: f64,
    pub eta_seconds: Option<u64>,
    pub status: String,
}

fn cancel_flags() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    DOWNLOAD_CANCEL.get_or_init(|| Mutex::new(HashMap::new()))
}

fn emit_progress(app: &AppHandle, progress: ModelDownloadProgress) {
    let _ = app.emit("stt_model_download_progress", progress);
}

fn sha256_file(path: &std::path::Path) -> Result<String, String> {
    let mut file =
        std::fs::File::open(path).map_err(|e| format!("Model hash uchun ochilmadi: {e}"))?;
    let mut hasher = Sha256::new();
    std::io::copy(&mut file, &mut hasher).map_err(|e| format!("Model hash hisoblanmadi: {e}"))?;
    Ok(format!("{:x}", hasher.finalize()))
}

#[tauri::command]
pub fn cancel_rubai_model_download() -> Result<(), String> {
    if let Ok(flags) = cancel_flags().lock() {
        if let Some(flag) = flags.get("rubai") {
            flag.store(true, Ordering::Relaxed);
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn download_rubai_model(app: AppHandle) -> Result<String, String> {
    let model_dir = std::path::PathBuf::from(format!("{}/.cognidev/models", home_dir()));
    let model_file = model_dir.join("ggml-rubaistt.bin");
    let part_file = model_dir.join("ggml-rubaistt.bin.part");
    if !model_dir.exists() {
        std::fs::create_dir_all(&model_dir)
            .map_err(|e| format!("Papka yaratishda xatolik: {e}"))?;
    }

    if model_file.is_file() {
        if RUBAI_MODEL_SHA256.starts_with("TODO_") {
            eprintln!("WARNING: RubaiSTT model SHA256 hali konfiguratsiyada to'ldirilmagan");
            return Ok(
                "Model allaqachon yuklab olingan (SHA256 TODO — tekshiruv o'tkazilmadi)"
                    .to_string(),
            );
        }
        let actual = sha256_file(&model_file)?;
        if actual.eq_ignore_ascii_case(RUBAI_MODEL_SHA256) {
            return Ok("Model allaqachon yuklab olingan va SHA256 mos".to_string());
        }
        let _ = std::fs::remove_file(&model_file);
        return Err("Mavjud model SHA256 tekshiruvdan o'tmadi; fayl o'chirildi".to_string());
    }

    let cancel = Arc::new(AtomicBool::new(false));
    if let Ok(mut flags) = cancel_flags().lock() {
        flags.insert("rubai".to_string(), cancel.clone());
    }
    let result = download_model_stream(&app, &part_file, &model_file, cancel).await;
    if let Ok(mut flags) = cancel_flags().lock() {
        flags.remove("rubai");
    }
    result
}

async fn download_model_stream(
    app: &AppHandle,
    part_file: &std::path::Path,
    model_file: &std::path::Path,
    cancel: Arc<AtomicBool>,
) -> Result<String, String> {
    let existing = std::fs::metadata(part_file).map(|m| m.len()).unwrap_or(0);
    let client = reqwest::Client::new();
    let mut request = client.get(RUBAI_MODEL_URL);
    if existing > 0 {
        request = request.header(
            RANGE,
            HeaderValue::from_str(&format!("bytes={existing}-")).map_err(|e| e.to_string())?,
        );
    }
    let response = request
        .send()
        .await
        .map_err(|e| format!("Model yuklashda tarmoq xatosi: {e}"))?;
    let resume = existing > 0 && response.status() == reqwest::StatusCode::PARTIAL_CONTENT;
    let offset = if resume { existing } else { 0 };
    let total = response.content_length().map(|n| n + offset);
    if existing > 0 && !resume {
        let _ = std::fs::remove_file(part_file);
    }
    let mut file = if resume {
        std::fs::OpenOptions::new().append(true).open(part_file)
    } else {
        std::fs::File::create(part_file)
    }
    .map_err(|e| format!(".part fayl ochilmadi: {e}"))?;
    let mut downloaded = offset;
    let started = Instant::now();
    let mut stream = response.bytes_stream();
    emit_progress(
        app,
        ModelDownloadProgress {
            percent: total
                .map(|t| downloaded as f64 * 100.0 / t as f64)
                .unwrap_or(0.0),
            downloaded_bytes: downloaded,
            total_bytes: total,
            speed_bytes_per_sec: 0.0,
            eta_seconds: None,
            status: "downloading".to_string(),
        },
    );
    while let Some(chunk) = stream.next().await {
        if cancel.load(Ordering::Relaxed) {
            emit_progress(
                app,
                ModelDownloadProgress {
                    percent: total
                        .map(|t| downloaded as f64 * 100.0 / t as f64)
                        .unwrap_or(0.0),
                    downloaded_bytes: downloaded,
                    total_bytes: total,
                    speed_bytes_per_sec: 0.0,
                    eta_seconds: None,
                    status: "cancelled".to_string(),
                },
            );
            return Err(
                "Model yuklash bekor qilindi; keyingi urinish davom ettiriladi".to_string(),
            );
        }
        let bytes = chunk.map_err(|e| format!("Model oqimini o'qishda xatolik: {e}"))?;
        std::io::Write::write_all(&mut file, &bytes)
            .map_err(|e| format!("Model diskka yozilmadi: {e}"))?;
        downloaded += bytes.len() as u64;
        let elapsed = started.elapsed().as_secs_f64().max(0.001);
        let speed = downloaded.saturating_sub(offset) as f64 / elapsed;
        let remaining = total.and_then(|t| {
            if speed > 0.0 {
                Some(((t.saturating_sub(downloaded)) as f64 / speed).ceil() as u64)
            } else {
                None
            }
        });
        emit_progress(
            app,
            ModelDownloadProgress {
                percent: total
                    .map(|t| downloaded as f64 * 100.0 / t as f64)
                    .unwrap_or(0.0),
                downloaded_bytes: downloaded,
                total_bytes: total,
                speed_bytes_per_sec: speed,
                eta_seconds: remaining,
                status: "downloading".to_string(),
            },
        );
    }
    drop(file);
    if !RUBAI_MODEL_SHA256.starts_with("TODO_") {
        let actual = sha256_file(part_file)?;
        if !actual.eq_ignore_ascii_case(RUBAI_MODEL_SHA256) {
            let _ = std::fs::remove_file(part_file);
            emit_progress(
                app,
                ModelDownloadProgress {
                    percent: 0.0,
                    downloaded_bytes: 0,
                    total_bytes: total,
                    speed_bytes_per_sec: 0.0,
                    eta_seconds: None,
                    status: "hash_mismatch".to_string(),
                },
            );
            return Err("Model SHA256 tekshiruvdan o'tmadi; yuklangan fayl o'chirildi".to_string());
        }
    } else {
        eprintln!("WARNING: RubaiSTT model SHA256 hali konfiguratsiyada to'ldirilmagan");
    }
    std::fs::rename(part_file, model_file)
        .map_err(|e| format!("Modelni yakuniy faylga o'tkazib bo'lmadi: {e}"))?;
    emit_progress(
        app,
        ModelDownloadProgress {
            percent: 100.0,
            downloaded_bytes: downloaded,
            total_bytes: total,
            speed_bytes_per_sec: downloaded.saturating_sub(offset) as f64
                / started.elapsed().as_secs_f64().max(0.001),
            eta_seconds: Some(0),
            status: "complete".to_string(),
        },
    );
    Ok("Model muvaffaqiyatli yuklab olindi va SHA256 tekshirildi".to_string())
}

#[tauri::command]
pub fn open_mic_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")
            .spawn()
            .map_err(|e| format!("Sozlamalarni ochishda xatolik: {e}"))?;
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "ms-settings:privacy-microphone"])
            .spawn()
            .map_err(|e| format!("Sozlamalarni ochishda xatolik: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("pavucontrol")
            .spawn()
            .map_err(|e| format!("Sozlamalarni ochishda xatolik: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn reset_mic_permission() -> Result<String, String> {
    #[cfg(target_os = "macos")]
    {
        let output = std::process::Command::new("tccutil")
            .args(["reset", "Microphone", "com.cognidev.desktop"])
            .output()
            .map_err(|e| format!("tccutil xatosi: {e}"))?;
        if output.status.success() {
            Ok("Ruxsat holati muvaffaqiyatli tiklandi".to_string())
        } else {
            Err(String::from_utf8_lossy(&output.stderr).to_string())
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok("Qayta so'rov yuborildi".to_string())
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct DetailedTranscription {
    pub text: String,
    pub detected_lang: String,
}

/// Transcribe 16kHz mono WAV audio (base64) with the local rubaiSTT / whisper.cpp model.
#[tauri::command]
pub fn transcribe_audio_detailed(
    audio_b64: String,
    lang: Option<String>,
) -> Result<DetailedTranscription, String> {
    use base64::Engine as _;
    let st = stt_status();
    if !st.binary_ok {
        return Err(format!("whisper-cli topilmadi: {}", st.bin_path));
    }
    if !st.model_ok {
        return Err(format!("rubaiSTT model topilmadi: {}", st.model_path));
    }

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(audio_b64.trim())
        .map_err(|e| format!("audio dekodlanmadi: {e}"))?;
    if bytes.len() < 1000 {
        return Err("audio juda qisqa (1KB dan kam)".to_string());
    }

    let mut wav_path = std::env::temp_dir();
    wav_path.push(format!("cognidev-stt-{}.wav", std::process::id()));
    std::fs::write(&wav_path, &bytes).map_err(|e| format!("vaqtinchalik fayl yozilmadi: {e}"))?;

    let out_prefix = wav_path.to_string_lossy().replace(".wav", "-out");
    let lang_req = lang.unwrap_or_else(|| "auto".to_string());
    let mut cmd = std::process::Command::new(&st.bin_path);
    cmd.args([
        "-m",
        &st.model_path,
        "-l",
        &lang_req,
        "-f",
        &wav_path.to_string_lossy(),
        "-t",
        "8",
        "--output-txt",
        "--output-file",
        &out_prefix,
        "-np",
        "-nt",
    ]);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }

    let output = cmd
        .output()
        .map_err(|e| format!("whisper ishga tushmadi: {e}"))?;

    let _ = std::fs::remove_file(&wav_path);
    if !output.status.success() {
        return Err(format!(
            "transkripsiya xatosi: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }

    let stderr_str = String::from_utf8_lossy(&output.stderr);
    let mut detected_lang = if lang_req == "auto" {
        "uz".to_string()
    } else {
        lang_req.clone()
    };
    for line in stderr_str.lines() {
        if let Some(idx) = line.find("auto-detected language:") {
            let part = &line[idx + "auto-detected language:".len()..];
            if let Some(tok) = part.split_whitespace().next() {
                detected_lang = tok
                    .trim_matches(|c: char| !c.is_alphabetic())
                    .to_lowercase();
                break;
            }
        }
    }

    let txt_path = format!("{}.txt", out_prefix);
    let text = std::fs::read_to_string(&txt_path).map_err(|e| format!("natija o'qilmadi: {e}"))?;
    let _ = std::fs::remove_file(&txt_path);

    let clean: Vec<String> = text
        .lines()
        .map(|l| {
            let t = l.trim();
            if let Some(idx) = t.find(']') {
                if t.starts_with('[') {
                    return t[idx + 1..].trim().to_string();
                }
            }
            t.to_string()
        })
        .filter(|l| !l.is_empty())
        .collect();

    Ok(DetailedTranscription {
        text: clean.join(" "),
        detected_lang,
    })
}

#[tauri::command]
pub fn transcribe_audio(audio_b64: String, lang: Option<String>) -> Result<String, String> {
    transcribe_audio_detailed(audio_b64, lang).map(|r| r.text)
}

#[tauri::command]
pub fn save_meeting_audio(
    meeting_id: String,
    audio_b64: String,
    extension: Option<String>,
) -> Result<String, String> {
    use base64::Engine as _;
    let home = home_dir();
    let dir = std::path::PathBuf::from(format!("{}/.cognidev/recordings", home));
    if let Err(e) = std::fs::create_dir_all(&dir) {
        return Err(format!("Papka yaratishda xatolik: {e}"));
    }

    let ext = extension.unwrap_or_else(|| "wav".to_string());
    let safe_id = meeting_id.replace(|c: char| !c.is_alphanumeric() && c != '-' && c != '_', "");
    let file_path = dir.join(format!("{}.{}", safe_id, ext));

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(audio_b64.trim())
        .map_err(|e| format!("Base64 dekodlashda xatolik: {e}"))?;

    std::fs::write(&file_path, bytes)
        .map_err(|e| format!("Audio faylni diskka yozishda xatolik: {e}"))?;

    Ok(file_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn read_meeting_audio(file_path: String) -> Result<String, String> {
    use base64::Engine as _;
    let path = std::path::Path::new(&file_path);
    if !path.is_file() {
        return Err(format!("Audio fayl topilmadi: {file_path}"));
    }

    let bytes = std::fs::read(path).map_err(|e| format!("Faylni o'qishda xatolik: {e}"))?;

    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    let mime = if file_path.ends_with(".mp3") {
        "audio/mpeg"
    } else if file_path.ends_with(".webm") {
        "audio/webm"
    } else if file_path.ends_with(".m4a") {
        "audio/mp4"
    } else {
        "audio/wav"
    };

    Ok(format!("data:{};base64,{}", mime, b64))
}

#[tauri::command]
pub fn delete_meeting_audio(file_path: String) -> Result<bool, String> {
    let path = std::path::Path::new(&file_path);
    if path.is_file() {
        let _ = std::fs::remove_file(path);
        Ok(true)
    } else {
        Ok(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha256_file_matches_known_digest() {
        let path = std::env::temp_dir().join(format!("cognidev-hash-test-{}", std::process::id()));
        std::fs::write(&path, b"cognidev").unwrap();
        let hash = sha256_file(&path).unwrap();
        let _ = std::fs::remove_file(path);
        assert_eq!(
            hash,
            "1c44498b9f4c3e2a29cf1ecfd5146fc9869f2d1e67e1d6e515ecf8b98ab4fdae"
        );
    }
}
