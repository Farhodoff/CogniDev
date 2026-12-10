use keyring::Entry;
use rand::{distributions::Alphanumeric, Rng};
use std::sync::{Mutex, OnceLock};

const KEYRING_SERVICE: &str = "com.cognidev.desktop";

struct RuntimeMetricsConfig {
    token: String,
    port: u16,
}

fn runtime_metrics() -> &'static Mutex<RuntimeMetricsConfig> {
    static CONFIG: OnceLock<Mutex<RuntimeMetricsConfig>> = OnceLock::new();
    CONFIG.get_or_init(|| {
        Mutex::new(RuntimeMetricsConfig {
            token: generate_metrics_token(),
            port: 8787,
        })
    })
}

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, account).map_err(|e| format!("Keychain entry yaratilmadi: {e}"))
}

pub fn get_secret(account: &str) -> Result<Option<String>, String> {
    match entry(account)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Keychain o'qishda xatolik: {e}")),
    }
}

pub fn set_secret(account: &str, value: &str) -> Result<(), String> {
    entry(account)?
        .set_password(value)
        .map_err(|e| format!("Keychain yozishda xatolik: {e}"))
}

pub fn delete_secret(account: &str) -> Result<(), String> {
    match entry(account)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Keychain o'chirishda xatolik: {e}")),
    }
}

pub fn generate_metrics_token() -> String {
    rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(48)
        .map(char::from)
        .collect()
}

pub fn metrics_token() -> Result<String, String> {
    runtime_metrics()
        .lock()
        .map(|config| config.token.clone())
        .map_err(|_| "Metrics sozlamalari qulflandi".to_string())
}

pub fn regenerate_metrics_token() -> Result<String, String> {
    let token = generate_metrics_token();
    runtime_metrics()
        .lock()
        .map_err(|_| "Metrics sozlamalari qulflandi".to_string())?
        .token = token.clone();
    Ok(token)
}

pub fn metrics_port() -> Result<u16, String> {
    runtime_metrics()
        .lock()
        .map(|config| config.port)
        .map_err(|_| "Metrics sozlamalari qulflandi".to_string())
}

pub fn set_metrics_port(port: u16) -> Result<(), String> {
    if port == 0 {
        return Err("Metrics port 0 bo'lishi mumkin emas".to_string());
    }
    runtime_metrics()
        .lock()
        .map_err(|_| "Metrics sozlamalari qulflandi".to_string())?
        .port = port;
    Ok(())
}

#[tauri::command]
pub fn keychain_get(namespace: String, service: String) -> Result<Option<String>, String> {
    get_secret(&format!("{namespace}:{service}"))
}

#[tauri::command]
pub fn keychain_set(namespace: String, service: String, value: String) -> Result<(), String> {
    if value.len() > 16 * 1024 {
        return Err("Keychain qiymati juda katta".to_string());
    }
    set_secret(&format!("{namespace}:{service}"), &value)
}

#[tauri::command]
pub fn keychain_delete(namespace: String, service: String) -> Result<(), String> {
    delete_secret(&format!("{namespace}:{service}"))
}

#[tauri::command]
pub fn keychain_migrate(namespace: String, service: String, value: String) -> Result<(), String> {
    if namespace.trim().is_empty() || service.trim().is_empty() {
        return Err("Keychain migration namespace/service bo'sh bo'lishi mumkin emas".to_string());
    }
    if value.len() > 16 * 1024 {
        return Err("Keychain qiymati juda katta".to_string());
    }
    set_secret(&format!("{namespace}:{service}"), &value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_metrics_token_is_nontrivial() {
        let token = generate_metrics_token();
        assert_eq!(token.len(), 48);
    }
}
