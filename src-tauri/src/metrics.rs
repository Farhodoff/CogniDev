use axum::{
    extract::{DefaultBodyLimit, Path, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, put},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter};
use tokio::net::TcpListener;

pub const METRICS_EVENT: &str = "metrics_update";

#[derive(Debug, Serialize)]
pub struct MetricsConfig {
    pub host: String,
    pub port: u16,
    pub token: String,
}
const MAX_BODY_BYTES: usize = 1024 * 1024;
const RATE_LIMIT_REQUESTS: u32 = 60;
const RATE_LIMIT_WINDOW: Duration = Duration::from_secs(60);

#[derive(Clone)]
pub struct MetricsState {
    token: String,
    metrics: Arc<Mutex<Value>>,
    limiter: Arc<Mutex<HashMap<String, RateWindow>>>,
    app: Option<AppHandle>,
}

#[derive(Clone)]
struct RateWindow {
    started: Instant,
    count: u32,
}

#[derive(Debug, Deserialize)]
struct MetricsPayload {
    #[serde(flatten)]
    fields: HashMap<String, Value>,
}

#[derive(Debug, Serialize)]
struct ErrorBody {
    success: bool,
    error: String,
}

pub fn router(state: MetricsState) -> Router {
    Router::new()
        .route("/api/v1/metrics", get(get_metrics))
        .route("/api/v1/metrics/{id}", put(put_metrics))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .with_state(state)
}

fn authorize(state: &MetricsState, headers: &HeaderMap) -> Result<(), Box<Response>> {
    let token_ok = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .map(|value| value == state.token)
        .unwrap_or(false);
    if !token_ok {
        return Err(Box::new(error(
            StatusCode::UNAUTHORIZED,
            "Authorization: Bearer <token> talab qilinadi",
        )));
    }
    let mut limiter = state.limiter.lock().map_err(|_| {
        Box::new(error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Rate limiter ishlamadi",
        ))
    })?;
    let now = Instant::now();
    let window = limiter.entry("loopback".to_string()).or_insert(RateWindow {
        started: now,
        count: 0,
    });
    if now.duration_since(window.started) >= RATE_LIMIT_WINDOW {
        window.started = now;
        window.count = 0;
    }
    if window.count >= RATE_LIMIT_REQUESTS {
        return Err(Box::new(error(
            StatusCode::TOO_MANY_REQUESTS,
            "Rate limit: daqiqasiga 60 ta so'rov",
        )));
    }
    window.count += 1;
    Ok(())
}

async fn get_metrics(State(state): State<MetricsState>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(response) = authorize(&state, &headers) {
        return *response;
    }
    let metrics = state
        .metrics
        .lock()
        .map(|v| v.clone())
        .unwrap_or_else(|_| json!({}));
    (
        StatusCode::OK,
        Json(json!({ "success": true, "metrics": metrics })),
    )
        .into_response()
}

async fn put_metrics(
    State(state): State<MetricsState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Json(payload): Json<MetricsPayload>,
) -> impl IntoResponse {
    if let Err(response) = authorize(&state, &headers) {
        return *response;
    }
    if id.is_empty() || id.len() > 128 {
        return error(StatusCode::BAD_REQUEST, "Metric id noto'g'ri");
    }
    if let Err(message) = validate_payload(&payload.fields) {
        return error(StatusCode::BAD_REQUEST, &message);
    }

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    let snapshot = json!({ "id": id, "timestamp": timestamp, "metrics": payload.fields });
    if let Ok(mut metrics) = state.metrics.lock() {
        *metrics = snapshot.clone();
    }
    if let Some(app) = &state.app {
        let _ = app.emit(METRICS_EVENT, &snapshot);
    }
    (StatusCode::OK, Json(json!({ "success": true, "id": snapshot["id"], "timestamp": timestamp, "metrics": snapshot["metrics"] }))).into_response()
}

fn validate_payload(fields: &HashMap<String, Value>) -> Result<(), String> {
    let supported = [
        "weeklyOverview",
        "weekly_overview",
        "currentFocus",
        "current_focus",
        "progressBar",
        "progress_bar",
    ];
    if fields.is_empty() || !fields.keys().any(|key| supported.contains(&key.as_str())) {
        return Err("No valid metric payload provided".to_string());
    }
    for key in supported {
        if let Some(value) = fields.get(key) {
            if !value.is_object() && !(key.contains("Focus") && value.is_array()) {
                return Err(format!("{key} object yoki array bo'lishi kerak"));
            }
        }
    }
    if let Some(progress) = fields
        .get("progressBar")
        .or_else(|| fields.get("progress_bar"))
    {
        if let Some(object) = progress.as_object() {
            if let Some(value) = object.get("percentage").or_else(|| object.get("percent")) {
                if !value.is_number() {
                    return Err("progressBar.percentage number bo'lishi kerak".to_string());
                }
            }
        }
    }
    Ok(())
}

fn error(status: StatusCode, message: &str) -> Response {
    let mut response = (
        status,
        Json(ErrorBody {
            success: false,
            error: message.to_string(),
        }),
    )
        .into_response();
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    response
}

#[tauri::command]
pub fn get_metrics_config() -> Result<MetricsConfig, String> {
    Ok(MetricsConfig {
        host: "127.0.0.1".to_string(),
        port: crate::secrets::metrics_port()?,
        token: crate::secrets::metrics_token()?,
    })
}

#[tauri::command]
pub fn regenerate_metrics_token() -> Result<MetricsConfig, String> {
    Ok(MetricsConfig {
        host: "127.0.0.1".to_string(),
        port: crate::secrets::metrics_port()?,
        token: crate::secrets::regenerate_metrics_token()?,
    })
}

#[tauri::command]
pub fn set_metrics_port(port: u16) -> Result<MetricsConfig, String> {
    crate::secrets::set_metrics_port(port)?;
    Ok(MetricsConfig {
        host: "127.0.0.1".to_string(),
        port,
        token: crate::secrets::metrics_token()?,
    })
}

pub async fn start(app: AppHandle, token: String, port: u16) -> Result<(), String> {
    let listener = TcpListener::bind(("127.0.0.1", port))
        .await
        .map_err(|e| format!("Metrics server 127.0.0.1:{port} portiga ulanmagan: {e}"))?;
    let state = MetricsState {
        token,
        metrics: Arc::new(Mutex::new(json!({}))),
        limiter: Arc::new(Mutex::new(HashMap::new())),
        app: Some(app),
    };
    let server = axum::serve(listener, router(state));
    tauri::async_runtime::spawn(async move {
        if let Err(error) = server.await {
            eprintln!("Metrics server to'xtadi: {error}");
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    fn test_router() -> Router {
        let state = MetricsState {
            token: "test-token".to_string(),
            metrics: Arc::new(Mutex::new(json!({}))),
            limiter: Arc::new(Mutex::new(HashMap::new())),
            app: None,
        };
        router(state)
    }

    #[tokio::test]
    async fn rejects_missing_or_invalid_token_with_401() {
        let app = test_router();
        let request = Request::builder()
            .uri("/api/v1/metrics")
            .body(Body::empty())
            .unwrap();
        assert_eq!(
            app.clone().oneshot(request).await.unwrap().status(),
            StatusCode::UNAUTHORIZED
        );
        let request = Request::builder()
            .uri("/api/v1/metrics")
            .header("authorization", "Bearer bad")
            .body(Body::empty())
            .unwrap();
        assert_eq!(
            app.oneshot(request).await.unwrap().status(),
            StatusCode::UNAUTHORIZED
        );
    }

    #[tokio::test]
    async fn accepts_valid_token_and_rejects_bad_json_or_types() {
        let app = test_router();
        let request = Request::builder()
            .method("PUT")
            .uri("/api/v1/metrics/x")
            .header("authorization", "Bearer test-token")
            .header("content-type", "application/json")
            .body(Body::from("not-json"))
            .unwrap();
        assert_eq!(
            app.clone().oneshot(request).await.unwrap().status(),
            StatusCode::BAD_REQUEST
        );
        let request = Request::builder()
            .method("PUT")
            .uri("/api/v1/metrics/x")
            .header("authorization", "Bearer test-token")
            .header("content-type", "application/json")
            .body(Body::from(r#"{"progressBar":{"percentage":"bad"}}"#))
            .unwrap();
        assert_eq!(
            app.oneshot(request).await.unwrap().status(),
            StatusCode::BAD_REQUEST
        );
    }

    #[tokio::test]
    async fn rejects_payload_over_limit_with_413() {
        let app = test_router();
        let body = vec![b'a'; MAX_BODY_BYTES + 1];
        let request = Request::builder()
            .method("PUT")
            .uri("/api/v1/metrics/x")
            .header("authorization", "Bearer test-token")
            .header("content-type", "application/json")
            .body(Body::from(body))
            .unwrap();
        assert_eq!(
            app.oneshot(request).await.unwrap().status(),
            StatusCode::PAYLOAD_TOO_LARGE
        );
    }

    #[tokio::test]
    async fn serves_on_a_random_loopback_port() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let address = listener.local_addr().unwrap();
        assert_eq!(address.ip().to_string(), "127.0.0.1");
        let server = axum::serve(listener, test_router());
        let task = tokio::spawn(async move {
            let _ = server.await;
        });
        let response = reqwest::Client::new()
            .get(format!("http://{address}/api/v1/metrics"))
            .header("authorization", "Bearer test-token")
            .send()
            .await
            .unwrap();
        assert_eq!(response.status(), reqwest::StatusCode::OK);
        task.abort();
    }

    #[tokio::test]
    async fn enforces_rate_limit() {
        let app = test_router();
        for _ in 0..RATE_LIMIT_REQUESTS {
            let request = Request::builder()
                .uri("/api/v1/metrics")
                .header("authorization", "Bearer test-token")
                .body(Body::empty())
                .unwrap();
            assert_ne!(
                app.clone().oneshot(request).await.unwrap().status(),
                StatusCode::TOO_MANY_REQUESTS
            );
        }
        let request = Request::builder()
            .uri("/api/v1/metrics")
            .header("authorization", "Bearer test-token")
            .body(Body::empty())
            .unwrap();
        assert_eq!(
            app.oneshot(request).await.unwrap().status(),
            StatusCode::TOO_MANY_REQUESTS
        );
    }
}
