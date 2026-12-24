//! Soroi Monitor for Rust apps.
//!
//! ```no_run
//! soroi_monitor::set_enabled(true); // The app's "Send crash reports" setting.
//! soroi_monitor::init(soroi_monitor::Options {
//!     dsn: "https://<key>@monitor.soroi.dev/<project>".into(),
//!     release: Some(concat!("my-app@", env!("CARGO_PKG_VERSION")).into()),
//!     environment: Some("production".into()),
//!     state_dir: "/home/me/.local/state/my-app".into(),
//! });
//! ```
//!
//! A panic is written to `<state_dir>/reports/` and sent on the next start.
//! Errors and messages are sent at once on a background thread.
//! Bug reports (`send_report`) are sent at once and work even when reports are off.

use std::collections::VecDeque;
use std::hash::{BuildHasher, Hasher};
use std::panic::PanicHookInfo;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Once, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Map, Value};

mod dsn;
mod frames;
mod os;
mod queue;
mod transport;

use frames::Frame;
use transport::Sent;

const SDK_NAME: &str = "soroi-monitor";
const MAX_EVENTS_PER_MINUTE: u64 = 30;
const MAX_REPORTS_PER_MINUTE: u64 = 5;
const MAX_BREADCRUMBS: usize = 50;

/// Settings for [`init`].
#[derive(Clone, Debug, Default)]
pub struct Options {
    /// From the project's setup page: `https://<key>@<host>/<project>`.
    pub dsn: String,
    /// The app version, e.g. `dayglass@0.2.6`. Issues show the first and last release.
    pub release: Option<String>,
    /// E.g. `production` or `development`.
    pub environment: Option<String>,
    /// The app's state folder. Panics wait in `<state_dir>/reports/` until the next start.
    pub state_dir: PathBuf,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Level {
    Fatal,
    Error,
    Warning,
    Info,
}

impl Level {
    fn as_str(self) -> &'static str {
        match self {
            Level::Fatal => "fatal",
            Level::Error => "error",
            Level::Warning => "warning",
            Level::Info => "info",
        }
    }
}

/// A bug report that a person wrote in the app.
#[derive(Clone, Debug, Default)]
pub struct Report {
    pub message: String,
    /// Where to reply. Leave it `None` when the person did not give one.
    pub email: Option<String>,
}

#[derive(Debug)]
pub enum ReportError {
    /// `init` did not run or got a broken DSN.
    NotInitialized,
    /// The message is empty.
    Empty,
    /// More than 5 reports in a minute.
    RateLimited,
    /// Soroi Monitor answered with this HTTP status.
    Rejected(u16),
    /// No answer: offline, DNS or a timeout.
    Network(String),
}

impl std::fmt::Display for ReportError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ReportError::NotInitialized => write!(f, "Soroi Monitor is not set up"),
            ReportError::Empty => write!(f, "the report is empty"),
            ReportError::RateLimited => write!(f, "too many reports, try again in a minute"),
            ReportError::Rejected(status) => {
                write!(f, "the server refused the report (HTTP {status})")
            }
            ReportError::Network(error) => write!(f, "could not reach the server: {error}"),
        }
    }
}

impl std::error::Error for ReportError {}

struct Client {
    dsn: dsn::Dsn,
    release: Option<String>,
    environment: Option<String>,
    state_dir: PathBuf,
}

struct Breadcrumb {
    timestamp: u64,
    category: String,
    message: String,
    level: Level,
}

struct RateLimit {
    minute: AtomicU64,
    count: AtomicU64,
}

impl RateLimit {
    const fn new() -> Self {
        RateLimit {
            minute: AtomicU64::new(0),
            count: AtomicU64::new(0),
        }
    }

    fn allow(&self, max: u64) -> bool {
        let minute = now_ms() / 60_000;
        if self.minute.swap(minute, Ordering::Relaxed) != minute {
            self.count.store(0, Ordering::Relaxed);
        }
        self.count.fetch_add(1, Ordering::Relaxed) < max
    }
}

static CLIENT: RwLock<Option<Arc<Client>>> = RwLock::new(None);
static ENABLED: AtomicBool = AtomicBool::new(true);
static BREADCRUMBS: Mutex<VecDeque<Breadcrumb>> = Mutex::new(VecDeque::new());
static LAST_EVENT_ID: Mutex<Option<String>> = Mutex::new(None);
static EVENTS: RateLimit = RateLimit::new();
static REPORTS: RateLimit = RateLimit::new();
static HOOK: Once = Once::new();

fn debug(message: impl FnOnce() -> String) {
    if std::env::var_os("SOROI_MONITOR_DEBUG").is_some() {
        eprintln!("[soroi-monitor] {}", message());
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// 32 hex characters, like the other SDKs. The std hasher has a random seed per process.
fn new_id() -> String {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let state = std::hash::RandomState::new();
    let mut parts = [0u64; 2];
    for (index, part) in parts.iter_mut().enumerate() {
        let mut hasher = state.build_hasher();
        hasher.write_u64(now_ms());
        hasher.write_u32(std::process::id());
        hasher.write_u64(COUNTER.fetch_add(1, Ordering::Relaxed));
        hasher.write_usize(index);
        *part = hasher.finish();
    }
    format!("{:016x}{:016x}", parts[0], parts[1])
}

fn client() -> Option<Arc<Client>> {
    match CLIENT.read() {
        Ok(guard) => guard.clone(),
        Err(poisoned) => poisoned.into_inner().clone(),
    }
}

fn set_last_event_id(id: &str) {
    if let Ok(mut last) = LAST_EVENT_ID.try_lock() {
        *last = Some(id.to_string());
    }
}

/// Starts the SDK: reads the DSN, installs the panic hook and sends the panics of earlier runs.
/// Returns false when the DSN is broken. Call it once, early in `main`.
pub fn init(options: Options) -> bool {
    let Some(dsn) = dsn::parse_dsn(&options.dsn) else {
        eprintln!(
            "[soroi-monitor] The DSN \"{}\" is not valid. Copy it from the project's setup page.",
            options.dsn
        );
        return false;
    };
    let client = Arc::new(Client {
        dsn,
        release: options.release.filter(|r| !r.is_empty()),
        environment: options.environment.filter(|e| !e.is_empty()),
        state_dir: options.state_dir,
    });
    // A crash in the last run is the most likely cause of a bug report right after the start.
    if let Some(id) = queue::files(&client.state_dir)
        .last()
        .and_then(|f| queue::event_id(f))
    {
        set_last_event_id(&id);
    }
    match CLIENT.write() {
        Ok(mut guard) => *guard = Some(client.clone()),
        Err(poisoned) => *poisoned.into_inner() = Some(client.clone()),
    }
    HOOK.call_once(|| {
        let previous = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            panic_hook(info);
            previous(info);
        }));
    });
    let spawned = std::thread::Builder::new()
        .name("soroi-monitor".into())
        .spawn(move || {
            os::tags();
            send_queued(&client);
        });
    if let Err(error) = spawned {
        debug(|| format!("could not start the send thread: {error}"));
    }
    true
}

/// The app's "Send crash reports" setting. Off: nothing automatic is queued or sent,
/// and panics that wait from earlier runs are deleted. Bug reports still work.
/// Call it before `init` when the setting is off, so the queue is not sent first.
pub fn set_enabled(enabled: bool) {
    ENABLED.store(enabled, Ordering::SeqCst);
    if !enabled {
        if let Some(client) = client() {
            queue::clear(&client.state_dir);
        }
    }
}

pub fn is_enabled() -> bool {
    ENABLED.load(Ordering::SeqCst)
}

/// Adds a step to "What happened before" on the next event or bug report. The last 50 are kept.
pub fn add_breadcrumb(category: impl Into<String>, message: impl Into<String>) {
    let crumb = Breadcrumb {
        timestamp: now_ms(),
        category: category.into().chars().take(60).collect(),
        message: frames::scrub_home(&message.into().chars().take(1000).collect::<String>()),
        level: Level::Info,
    };
    let mut crumbs = match BREADCRUMBS.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    if crumbs.len() >= MAX_BREADCRUMBS {
        crumbs.pop_front();
    }
    crumbs.push_back(crumb);
}

fn breadcrumbs_json() -> Value {
    // try_lock: the panic hook may run while this thread holds the lock.
    let Ok(crumbs) = BREADCRUMBS.try_lock() else {
        return json!([]);
    };
    Value::Array(
        crumbs
            .iter()
            .map(|crumb| {
                json!({
                    "timestamp": crumb.timestamp,
                    "category": crumb.category,
                    "message": crumb.message,
                    "level": crumb.level.as_str(),
                })
            })
            .collect(),
    )
}

fn tags_json(extra: &[(&str, String)]) -> Value {
    let mut tags: Map<String, Value> = os::tags()
        .iter()
        .map(|(k, v)| (k.clone(), Value::String(v.clone())))
        .collect();
    for (key, value) in extra {
        tags.insert(
            (*key).to_string(),
            Value::String(value.chars().take(200).collect()),
        );
    }
    Value::Object(tags)
}

fn event_json(
    client: &Client,
    id: &str,
    timestamp: u64,
    level: Level,
    message: Option<String>,
    exception: Option<(String, String, Vec<Frame>)>,
    tags: Value,
) -> Value {
    json!({
        "id": id,
        "timestamp": timestamp,
        "platform": "rust",
        "sdk": { "name": SDK_NAME, "version": env!("CARGO_PKG_VERSION") },
        "level": level.as_str(),
        "release": client.release,
        "environment": client.environment,
        "message": message,
        "exception": exception.map(|(kind, message, frames)| json!({
            "type": kind,
            "message": message,
            "frames": frames
                .iter()
                .enumerate()
                // Source lines only for the top frames: the rest is rarely read.
                .map(|(index, frame)| frame.to_json(index < 10))
                .collect::<Vec<_>>(),
        })),
        "tags": tags,
        "breadcrumbs": breadcrumbs_json(),
    })
}

fn panic_message(info: &PanicHookInfo) -> String {
    let payload = info.payload();
    let text = payload
        .downcast_ref::<&str>()
        .map(|s| s.to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "Box<dyn Any>".into());
    frames::scrub_home(&text)
}

fn panic_hook(info: &PanicHookInfo) {
    thread_local! {
        static IN_HOOK: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    }
    if !is_enabled() || IN_HOOK.with(|flag| flag.replace(true)) {
        return;
    }
    if let Some(client) = client() {
        let mut frames = frames::trim_panic_frames(frames::capture());
        if let Some(location) = info.location() {
            frames =
                frames::with_location(frames, location.file(), location.line(), location.column());
        }
        let thread = std::thread::current();
        let thread_name = thread.name().unwrap_or("unnamed").to_string();
        let id = new_id();
        let timestamp = now_ms();
        let event = event_json(
            &client,
            &id,
            timestamp,
            Level::Fatal,
            None,
            Some(("panic".into(), panic_message(info), frames)),
            tags_json(&[("thread", thread_name)]),
        );
        if queue::write(&client.state_dir, timestamp, &id, &event.to_string()) {
            set_last_event_id(&id);
        }
    }
    IN_HOOK.with(|flag| flag.set(false));
}

fn send_queued(client: &Client) {
    for file in queue::files(&client.state_dir) {
        if !is_enabled() {
            queue::clear(&client.state_dir);
            return;
        }
        let Ok(body) = std::fs::read_to_string(&file) else {
            continue;
        };
        match transport::post(&client.dsn.events_url, &client.dsn.key, &body) {
            Sent::Done(status) => {
                debug(|| format!("sent {} ({status})", file.display()));
                let _ = std::fs::remove_file(&file);
            }
            Sent::Retry(error) => {
                debug(|| format!("could not send queued events, will retry: {error}"));
                return;
            }
        }
    }
}

fn send_now(client: Arc<Client>, id: String, timestamp: u64, event: Value) {
    let spawned = std::thread::Builder::new()
        .name("soroi-monitor".into())
        .spawn(move || {
            let body = event.to_string();
            match transport::post(&client.dsn.events_url, &client.dsn.key, &body) {
                Sent::Done(status) => debug(|| format!("sent {id} ({status})")),
                Sent::Retry(error) => {
                    debug(|| format!("could not send {id}, queued: {error}"));
                    if is_enabled() {
                        queue::write(&client.state_dir, timestamp, &id, &body);
                    }
                }
            }
        });
    if let Err(error) = spawned {
        debug(|| format!("could not start the send thread: {error}"));
    }
}

fn short_type_name<E: ?Sized>() -> String {
    let full = std::any::type_name::<E>();
    if full.starts_with("dyn ") {
        return "Error".into();
    }
    let base = full.split('<').next().unwrap_or(full);
    base.rsplit("::").next().unwrap_or(base).to_string()
}

/// Sends an error with its `source()` chain and a stack trace. Returns the event id,
/// or `None` when reports are off, `init` did not run, or more than 30 events came this minute.
pub fn capture_error<E: std::error::Error + ?Sized>(error: &E) -> Option<String> {
    if !is_enabled() {
        return None;
    }
    let client = client()?;
    if !EVENTS.allow(MAX_EVENTS_PER_MINUTE) {
        return None;
    }
    let mut message = error.to_string();
    let mut source = error.source();
    while let Some(cause) = source {
        message.push_str(": ");
        message.push_str(&cause.to_string());
        source = cause.source();
    }
    let frames = frames::trim_capture_frames(frames::capture());
    let id = new_id();
    let timestamp = now_ms();
    let event = event_json(
        &client,
        &id,
        timestamp,
        Level::Error,
        None,
        Some((short_type_name::<E>(), frames::scrub_home(&message), frames)),
        tags_json(&[]),
    );
    set_last_event_id(&id);
    send_now(client, id.clone(), timestamp, event);
    Some(id)
}

/// Sends a message without a stack trace, e.g. "Sync gave up after 5 tries".
pub fn capture_message(message: &str, level: Level) -> Option<String> {
    if !is_enabled() {
        return None;
    }
    let client = client()?;
    if !EVENTS.allow(MAX_EVENTS_PER_MINUTE) {
        return None;
    }
    let id = new_id();
    let timestamp = now_ms();
    let event = event_json(
        &client,
        &id,
        timestamp,
        level,
        Some(frames::scrub_home(message)),
        None,
        tags_json(&[]),
    );
    if matches!(level, Level::Fatal | Level::Error) {
        set_last_event_id(&id);
    }
    send_now(client, id.clone(), timestamp, event);
    Some(id)
}

/// The id of the last error or panic event, also from the last run when it crashed.
pub fn last_event_id() -> Option<String> {
    LAST_EVENT_ID.lock().ok().and_then(|last| last.clone())
}

/// Sends a bug report that a person wrote. It blocks for up to 8 seconds, so call it
/// off the UI thread. It works even when automatic reports are off.
pub fn send_report(report: Report) -> Result<(), ReportError> {
    let client = client().ok_or(ReportError::NotInitialized)?;
    let message = report.message.trim();
    if message.is_empty() {
        return Err(ReportError::Empty);
    }
    if !REPORTS.allow(MAX_REPORTS_PER_MINUTE) {
        return Err(ReportError::RateLimited);
    }
    let body = json!({
        "message": message,
        "email": report.email.as_deref().map(str::trim).filter(|e| !e.is_empty()),
        "release": client.release,
        "environment": client.environment,
        "platform": "rust",
        "sdk": { "name": SDK_NAME, "version": env!("CARGO_PKG_VERSION") },
        "tags": tags_json(&[]),
        "breadcrumbs": breadcrumbs_json(),
        "lastEventId": last_event_id(),
    });
    match transport::post(&client.dsn.reports_url, &client.dsn.key, &body.to_string()) {
        Sent::Done(status) if (200..300).contains(&status) => Ok(()),
        Sent::Done(status) => Err(ReportError::Rejected(status)),
        Sent::Retry(error) => Err(ReportError::Network(error)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_32_hex_characters_and_differ() {
        let a = new_id();
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, new_id());
    }

    #[test]
    fn names_the_error_type() {
        assert_eq!(short_type_name::<std::io::Error>(), "Error");
        assert_eq!(
            short_type_name::<std::num::ParseIntError>(),
            "ParseIntError"
        );
        assert_eq!(short_type_name::<dyn std::error::Error>(), "Error");
    }
}
