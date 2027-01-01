use std::sync::OnceLock;
use std::time::Duration;

fn agent() -> &'static ureq::Agent {
    static AGENT: OnceLock<ureq::Agent> = OnceLock::new();
    AGENT.get_or_init(|| {
        ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(8)))
            .http_status_as_error(false)
            .user_agent(concat!("soroi-monitor-rust/", env!("CARGO_PKG_VERSION")))
            .build()
            .into()
    })
}

pub(crate) enum Sent {
    /// Stored, or refused for good (a 4xx). Either way, do not send it again.
    Done(u16),
    /// The network or the server failed. Try again later.
    Retry(String),
}

pub(crate) fn post(url: &str, key: &str, body: &str) -> Sent {
    let result = agent()
        .post(url)
        .header("Content-Type", "application/json")
        .header("X-Monitor-Key", key)
        .send(body);
    match result {
        Ok(response) => {
            let status = response.status().as_u16();
            if status >= 500 || status == 429 {
                Sent::Retry(format!("HTTP {status}"))
            } else {
                Sent::Done(status)
            }
        }
        Err(error) => Sent::Retry(error.to_string()),
    }
}
