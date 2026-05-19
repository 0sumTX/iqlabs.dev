use std::env;

use anyhow::{Context, Result};

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub bind_address: String,
    pub jetstreamer_binary: String,
    pub jetstreamer_rpc_url: String,
    pub slot_discovery_rpc_url: String,
    pub clickhouse_dsn: Option<String>,
    pub max_concurrency: usize,
    pub log_level: String,
}

impl AppConfig {
    pub fn from_env() -> Result<Self> {
        let bind_address =
            env::var("BIND_ADDRESS").unwrap_or_else(|_| "0.0.0.0:9000".to_string());
        let jetstreamer_binary =
            env::var("JETSTREAMER_BINARY").unwrap_or_else(|_| "/bin/iq_quickrun".to_string());
        let jetstreamer_rpc_url =
            env::var("JETSTREAMER_RPC_URL").context("JETSTREAMER_RPC_URL is required")?;
        let slot_discovery_rpc_url = env::var("SLOT_DISCOVERY_RPC_URL")
            .or_else(|_| env::var("IQ_RPC_URL"))
            .unwrap_or_else(|_| jetstreamer_rpc_url.clone());
        let clickhouse_dsn = env::var("JETSTREAMER_CLICKHOUSE_DSN").ok();
        let max_concurrency = env::var("MAX_CONCURRENCY")
            .ok()
            .and_then(|value| value.parse::<usize>().ok())
            .filter(|value| *value > 0)
            .unwrap_or(2);
        let log_level = env::var("LOG_LEVEL").unwrap_or_else(|_| "info".to_string());

        Ok(Self {
            bind_address,
            jetstreamer_binary,
            jetstreamer_rpc_url,
            slot_discovery_rpc_url,
            clickhouse_dsn,
            max_concurrency,
            log_level,
        })
    }
}
