mod config;

use std::collections::HashMap;
use std::process::Stdio;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use dotenvy::dotenv;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{OwnedSemaphorePermit, RwLock, Semaphore};
use tracing::{error, info, warn, Level};
use tracing_subscriber::EnvFilter;

use config::AppConfig;

#[derive(Clone)]
struct AppState {
    config: Arc<AppConfig>,
    semaphore: Arc<Semaphore>,
    statuses: Arc<RwLock<HashMap<String, ReplayStatus>>>,
}

#[derive(Debug, Deserialize)]
struct EnqueueRequest {
    session_pubkey: String,
}

#[derive(Debug, Serialize)]
struct EnqueueResponse {
    status: &'static str,
}

#[derive(Debug, Serialize)]
struct ErrorResponse {
    error: &'static str,
}

#[derive(Debug, Clone, Serialize)]
struct ReplayStatus {
    status: String,
    percent: Option<f32>,
    eta_seconds: Option<f32>,
    updated_at: i64,
}

impl ReplayStatus {
    fn new(status: &str) -> Self {
        Self {
            status: status.to_string(),
            percent: None,
            eta_seconds: None,
            updated_at: unix_timestamp(),
        }
    }
}

#[derive(Debug)]
struct ProgressUpdate {
    percent: f32,
    eta_seconds: Option<f32>,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenv().ok();
    let config = Arc::new(AppConfig::from_env()?);

    let env_filter = EnvFilter::try_from_default_env()
        .or_else(|_| EnvFilter::try_new(config.log_level.clone()))
        .unwrap_or_else(|_| EnvFilter::new("info"));

    tracing_subscriber::fmt()
        .with_env_filter(env_filter)
        .with_target(true)
        .with_max_level(Level::INFO)
        .init();

    let state = AppState {
        config: config.clone(),
        semaphore: Arc::new(Semaphore::new(config.max_concurrency)),
        statuses: Arc::new(RwLock::new(HashMap::new())),
    };

    let router = Router::new()
        .route("/healthz", get(healthcheck))
        .route("/replay", post(enqueue_replay))
        .route("/replay/status/:session_pubkey", get(replay_status))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&config.bind_address).await?;
    info!("listening on {}", config.bind_address);
    axum::serve(listener, router.into_make_service()).await?;
    Ok(())
}

async fn enqueue_replay(
    State(state): State<AppState>,
    Json(payload): Json<EnqueueRequest>,
) -> Response {
    if payload.session_pubkey.len() < 32 {
        let body = ErrorResponse {
            error: "invalid session_pubkey",
        };
        return (StatusCode::BAD_REQUEST, Json(body)).into_response();
    }

    let session_pubkey = payload.session_pubkey.clone();
    let config = state.config.clone();
    let semaphore = state.semaphore.clone();
    let statuses = state.statuses.clone();

    let should_spawn = {
        let mut map = statuses.write().await;
        match map.get(&session_pubkey) {
            Some(existing) if is_active_status(&existing.status) => false,
            _ => {
                map.insert(session_pubkey.clone(), ReplayStatus::new("queued"));
                true
            }
        }
    };

    if !should_spawn {
        return (
            StatusCode::ACCEPTED,
            Json(EnqueueResponse { status: "running" }),
        )
            .into_response();
    }

    tokio::spawn(async move {
        let permit = match semaphore.acquire_owned().await {
            Ok(permit) => permit,
            Err(err) => {
                update_status(&statuses, &session_pubkey, "failed", None, None).await;
                warn!("failed to acquire replay permit: {err}");
                return;
            }
        };
        run_replay_job(config, session_pubkey, permit, statuses).await;
    });

    (
        StatusCode::ACCEPTED,
        Json(EnqueueResponse { status: "queued" }),
    )
        .into_response()
}

async fn replay_status(
    State(state): State<AppState>,
    Path(session_pubkey): Path<String>,
) -> Response {
    let map = state.statuses.read().await;
    if let Some(status) = map.get(&session_pubkey) {
        return (StatusCode::OK, Json(status.clone())).into_response();
    }
    let body = ErrorResponse { error: "not found" };
    (StatusCode::NOT_FOUND, Json(body)).into_response()
}

async fn run_replay_job(
    config: Arc<AppConfig>,
    session_pubkey: String,
    _permit: OwnedSemaphorePermit,
    statuses: Arc<RwLock<HashMap<String, ReplayStatus>>>,
) {
    update_status(&statuses, &session_pubkey, "running", None, None).await;
    info!(session = %session_pubkey, "starting replay job");

    let mut command = Command::new(&config.jetstreamer_binary);
    command.arg(&session_pubkey);
    command.env("JETSTREAMER_RPC_URL", &config.jetstreamer_rpc_url);
    command.env("IQ_RPC_URL", &config.slot_discovery_rpc_url);
    command.env("IQ_SESSION_PDA_LIST", &session_pubkey);
    if let Some(dsn) = &config.clickhouse_dsn {
        command.env("JETSTREAMER_CLICKHOUSE_DSN", dsn);
    }
    command.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(err) => {
            update_status(&statuses, &session_pubkey, "failed", None, None).await;
            error!(session = %session_pubkey, "failed to spawn replay process: {err}");
            return;
        }
    };

    let stdout_task = if let Some(stdout) = child.stdout.take() {
        let session = session_pubkey.clone();
        let statuses = statuses.clone();
        Some(tokio::spawn(async move {
            stream_output(stdout, &session, statuses).await;
        }))
    } else {
        None
    };

    let stderr_task = if let Some(stderr) = child.stderr.take() {
        let session = session_pubkey.clone();
        let statuses = statuses.clone();
        Some(tokio::spawn(async move {
            stream_output(stderr, &session, statuses).await;
        }))
    } else {
        None
    };

    let status = match child.wait().await {
        Ok(status) => status,
        Err(err) => {
            update_status(&statuses, &session_pubkey, "failed", None, None).await;
            error!(session = %session_pubkey, "failed to wait on replay process: {err}");
            return;
        }
    };

    if let Some(task) = stdout_task {
        let _ = task.await;
    }
    if let Some(task) = stderr_task {
        let _ = task.await;
    }

    if status.success() {
        update_status(&statuses, &session_pubkey, "completed", Some(100.0), Some(0.0)).await;
        info!(session = %session_pubkey, "replay job completed");
    } else {
        update_status(&statuses, &session_pubkey, "failed", None, None).await;
        warn!(
            session = %session_pubkey,
            "replay process exited with {}",
            status
        );
    }
}

async fn stream_output<R: tokio::io::AsyncRead + Unpin>(
    reader: R,
    session_pubkey: &str,
    statuses: Arc<RwLock<HashMap<String, ReplayStatus>>>,
) {
    let mut lines = BufReader::new(reader).lines();
    while let Ok(Some(line)) = lines.next_line().await {
        if let Some(progress) = parse_progress_line(&line) {
            update_status(
                &statuses,
                session_pubkey,
                "running",
                Some(progress.percent),
                progress.eta_seconds,
            )
            .await;
        }
        println!("{}", line);
    }
}

fn parse_progress_line(line: &str) -> Option<ProgressUpdate> {
    let percent_idx = line.find('%')?;
    let prefix = line.get(..percent_idx)?;
    let percent_str = prefix.split_whitespace().last()?;
    let percent = percent_str.parse::<f32>().ok()?;

    let eta_idx = line.find("ETA:")?;
    let eta_part = line.get(eta_idx + 4..)?;
    let eta_token = eta_part.trim().split_whitespace().next()?;
    let eta_seconds = parse_eta_seconds(eta_token);

    Some(ProgressUpdate {
        percent,
        eta_seconds,
    })
}

fn parse_eta_seconds(token: &str) -> Option<f32> {
    let mut number = String::new();
    let mut minutes = 0.0_f32;
    let mut seconds = 0.0_f32;
    let mut has_unit = false;

    for ch in token.chars() {
        if ch.is_ascii_digit() || ch == '.' {
            number.push(ch);
            continue;
        }

        if ch == 'm' {
            if let Ok(value) = number.parse::<f32>() {
                minutes = value;
                has_unit = true;
            }
            number.clear();
            continue;
        }

        if ch == 's' {
            if let Ok(value) = number.parse::<f32>() {
                seconds = value;
                has_unit = true;
            }
            number.clear();
            continue;
        }
    }

    if !number.is_empty() {
        if let Ok(value) = number.parse::<f32>() {
            seconds = value;
            has_unit = true;
        }
    }

    if !has_unit {
        return None;
    }

    Some(minutes * 60.0 + seconds)
}

async fn update_status(
    statuses: &Arc<RwLock<HashMap<String, ReplayStatus>>>,
    session_pubkey: &str,
    status: &str,
    percent: Option<f32>,
    eta_seconds: Option<f32>,
) {
    let mut map = statuses.write().await;
    let entry = map
        .entry(session_pubkey.to_string())
        .or_insert_with(|| ReplayStatus::new(status));
    entry.status = status.to_string();
    if let Some(value) = percent {
        entry.percent = Some(value);
    }
    if let Some(value) = eta_seconds {
        entry.eta_seconds = Some(value);
    }
    entry.updated_at = unix_timestamp();
}

fn is_active_status(status: &str) -> bool {
    matches!(status, "queued" | "running")
}

fn unix_timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

async fn healthcheck() -> &'static str {
    "ok"
}
