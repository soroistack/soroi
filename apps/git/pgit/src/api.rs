use std::time::Duration;

use anyhow::{Result, anyhow};
use serde_json::Value;
use ureq::Agent;
use ureq::http::Response;

use crate::config::{self, UserConfig};

pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// An agent that returns 4xx and 5xx responses instead of errors, so callers can read `{"error"}`.
pub fn agent(timeout: Duration) -> Agent {
    Agent::config_builder()
        .timeout_global(Some(timeout))
        .http_status_as_error(false)
        .user_agent(format!("pgit/{VERSION}"))
        .build()
        .into()
}

/// The `error` field of an error body, or the raw body when it is not JSON.
pub fn error_text(resp: &mut Response<ureq::Body>) -> String {
    let status = resp.status().as_u16();
    let body = resp.body_mut().read_to_string().unwrap_or_default();
    let msg = serde_json::from_str::<Value>(&body)
        .ok()
        .and_then(|v| v["error"].as_str().map(str::to_string))
        .unwrap_or_else(|| body.trim().to_string());
    if msg.is_empty() { format!("HTTP {status}") } else { format!("{msg} (HTTP {status})") }
}

fn read_json(resp: &mut Response<ureq::Body>) -> Result<Value> {
    let body = resp.body_mut().with_config().limit(64 << 20).read_to_string()?;
    if body.trim().is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_str(&body).map_err(|e| anyhow!("the server sent invalid JSON: {e}"))
}

/// REST client for `/api/v1`, authenticated with a `pgt_` access token.
pub struct Client {
    base: String,
    token: String,
    agent: Agent,
}

impl Client {
    pub fn new(base: &str, token: &str) -> Client {
        Client { base: base.to_string(), token: token.to_string(), agent: agent(Duration::from_secs(60)) }
    }

    pub fn from_config() -> Result<Client> {
        let UserConfig { url, token } = config::load_user_config()?;
        Ok(Client::new(&url, &token))
    }

    fn url(&self, path: &str) -> String {
        format!("{}/api/v1{}", self.base, path)
    }

    fn auth(&self) -> String {
        format!("Bearer {}", self.token)
    }

    pub fn get(&self, path: &str, query: &[(&str, &str)]) -> Result<Value> {
        let resp = self
            .agent
            .get(&self.url(path))
            .header("Authorization", &self.auth())
            .query_pairs(query.iter().copied())
            .call();
        self.finish(resp)
    }

    pub fn post(&self, path: &str, body: &Value) -> Result<Value> {
        let resp = self.agent.post(&self.url(path)).header("Authorization", &self.auth()).send_json(body);
        self.finish(resp)
    }

    /// Fetches raw bytes and one response header, for job logs.
    pub fn get_bytes(&self, path: &str, query: &[(&str, &str)], header: &str) -> Result<(Vec<u8>, Option<String>)> {
        let resp = self
            .agent
            .get(&self.url(path))
            .header("Authorization", &self.auth())
            .query_pairs(query.iter().copied())
            .call();
        let mut resp = self.check(resp)?;
        let value = resp.headers().get(header).and_then(|v| v.to_str().ok()).map(str::to_string);
        let bytes = resp.body_mut().with_config().limit(u64::MAX).read_to_vec()?;
        Ok((bytes, value))
    }

    fn finish(&self, resp: Result<Response<ureq::Body>, ureq::Error>) -> Result<Value> {
        let mut resp = self.check(resp)?;
        read_json(&mut resp)
    }

    fn check(&self, resp: Result<Response<ureq::Body>, ureq::Error>) -> Result<Response<ureq::Body>> {
        let mut resp = resp.map_err(|e| anyhow!("Could not reach {}: {e}", self.base))?;
        let status = resp.status().as_u16();
        if status < 400 {
            return Ok(resp);
        }
        let msg = error_text(&mut resp);
        Err(match status {
            401 => anyhow!("The server rejected your token: {msg}. Run pgit login again."),
            403 => anyhow!("You do not have access: {msg}"),
            404 => anyhow!("Not found: {msg}. Check the name, and that you have access."),
            _ => anyhow!("Request failed: {msg}"),
        })
    }
}
