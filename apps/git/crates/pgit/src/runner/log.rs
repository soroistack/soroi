use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use super::api::{LogReply, RunnerApi};

pub const MASK: &[u8] = b"[MASKED]";
const MAX_CHUNK: usize = 1 << 20;
const SEND_EVERY: Duration = Duration::from_secs(1);
/// An empty chunk this often, so a quiet job still learns that it was canceled.
const HEARTBEAT: Duration = Duration::from_secs(10);

/// Replaces secrets in a byte stream. A secret can be split over two writes, so the
/// masker holds back a tail that could be the start of a secret.
pub struct Masker {
    secrets: Vec<Vec<u8>>,
    pending: Vec<u8>,
}

impl Masker {
    pub fn new(secrets: &[&str]) -> Masker {
        let secrets = secrets.iter().filter(|s| !s.is_empty()).map(|s| s.as_bytes().to_vec()).collect();
        Masker { secrets, pending: Vec::new() }
    }

    /// Returns the bytes that are safe to send now.
    pub fn push(&mut self, data: &[u8]) -> Vec<u8> {
        self.pending.extend_from_slice(data);
        self.scan(true)
    }

    /// Returns the rest when no more data comes.
    pub fn finish(&mut self) -> Vec<u8> {
        self.scan(false)
    }

    fn scan(&mut self, hold: bool) -> Vec<u8> {
        let p = &self.pending;
        let mut out = Vec::with_capacity(p.len());
        let mut i = 0;
        while i < p.len() {
            let rest = &p[i..];
            if let Some(secret) = self.secrets.iter().filter(|s| rest.starts_with(s)).max_by_key(|s| s.len()) {
                out.extend_from_slice(MASK);
                i += secret.len();
                continue;
            }
            if hold && self.secrets.iter().any(|s| rest.len() < s.len() && s.starts_with(rest)) {
                break;
            }
            out.push(p[i]);
            i += 1;
        }
        self.pending.drain(..i);
        out
    }
}

struct Shared {
    masker: Masker,
    buf: Vec<u8>,
}

/// The log of one running job. Writes are masked and buffered, and a thread sends
/// them to the server about once a second.
#[derive(Clone)]
pub struct JobLog {
    shared: Arc<Mutex<Shared>>,
    cancel: Arc<AtomicBool>,
}

pub struct LogSender {
    log: JobLog,
    closed: Arc<AtomicBool>,
    thread: JoinHandle<()>,
}

impl JobLog {
    pub fn start(api: RunnerApi, job_id: i64, job_token: String, secrets: &[&str]) -> LogSender {
        let log = JobLog {
            shared: Arc::new(Mutex::new(Shared { masker: Masker::new(secrets), buf: Vec::new() })),
            cancel: Arc::new(AtomicBool::new(false)),
        };
        let closed = Arc::new(AtomicBool::new(false));
        let thread = {
            let log = log.clone();
            let closed = closed.clone();
            thread::spawn(move || send_loop(&api, job_id, &job_token, &log, &closed))
        };
        LogSender { log, closed, thread }
    }

    pub fn write(&self, data: &[u8]) {
        let mut sh = self.shared.lock().unwrap();
        let safe = sh.masker.push(data);
        sh.buf.extend_from_slice(&safe);
    }

    pub fn line(&self, text: &str) {
        self.write(format!("{text}\n").as_bytes());
    }

    pub fn cancel_requested(&self) -> bool {
        self.cancel.load(Ordering::Relaxed)
    }

    fn take(&self) -> Vec<u8> {
        std::mem::take(&mut self.shared.lock().unwrap().buf)
    }

    fn put_back(&self, mut data: Vec<u8>) {
        let mut sh = self.shared.lock().unwrap();
        data.extend_from_slice(&sh.buf);
        sh.buf = data;
    }
}

impl LogSender {
    pub fn log(&self) -> &JobLog {
        &self.log
    }

    /// Sends the rest of the log and stops the sender thread.
    pub fn close(self) {
        {
            let mut sh = self.log.shared.lock().unwrap();
            let tail = sh.masker.finish();
            sh.buf.extend_from_slice(&tail);
        }
        self.closed.store(true, Ordering::Relaxed);
        self.thread.thread().unpark();
        let _ = self.thread.join();
    }
}

fn send_loop(api: &RunnerApi, job_id: i64, token: &str, log: &JobLog, closed: &AtomicBool) {
    let mut last_sent = Instant::now();
    let mut final_failures = 0;
    loop {
        let closing = closed.load(Ordering::Relaxed);
        let data = log.take();
        if !data.is_empty() || last_sent.elapsed() >= HEARTBEAT {
            match send_chunks(api, job_id, token, log, data) {
                Ok(()) => last_sent = Instant::now(),
                Err(()) if closing => {
                    // Give up after a few tries so the job can still be finished.
                    final_failures += 1;
                    if final_failures >= 5 {
                        eprintln!("Job {job_id}: could not send the end of the log. Dropping it.");
                        return;
                    }
                    thread::sleep(Duration::from_secs(final_failures));
                    continue;
                }
                Err(()) => {}
            }
        }
        if closing && log.shared.lock().unwrap().buf.is_empty() {
            return;
        }
        if !closing {
            thread::park_timeout(SEND_EVERY);
        }
    }
}

/// Sends data in chunks of at most 1 MB. On a network error the unsent part goes back
/// into the buffer for the next try.
fn send_chunks(api: &RunnerApi, job_id: i64, token: &str, log: &JobLog, data: Vec<u8>) -> Result<(), ()> {
    let mut start = 0;
    loop {
        let end = (start + MAX_CHUNK).min(data.len());
        match api.send_log(job_id, token, &data[start..end]) {
            LogReply::Ok { cancel } => {
                if cancel {
                    log.cancel.store(true, Ordering::Relaxed);
                }
            }
            LogReply::Gone(msg) => {
                // The server no longer accepts this job, for example because it was deleted.
                eprintln!("Job {job_id}: the server refused the log ({msg}). Stopping the job.");
                log.cancel.store(true, Ordering::Relaxed);
            }
            LogReply::Retry(msg) => {
                eprintln!("Job {job_id}: could not send the log ({msg}). Trying again.");
                log.put_back(data[start..].to_vec());
                return Err(());
            }
        }
        start = end;
        if start >= data.len() {
            return Ok(());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(secrets: &[&str], parts: &[&str]) -> String {
        let mut m = Masker::new(secrets);
        let mut out = Vec::new();
        for p in parts {
            out.extend(m.push(p.as_bytes()));
        }
        out.extend(m.finish());
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn masks_whole_secret() {
        assert_eq!(run(&["pgj_secret"], &["token is pgj_secret here\n"]), "token is [MASKED] here\n");
    }

    #[test]
    fn masks_secret_split_over_writes() {
        assert_eq!(run(&["pgj_secret"], &["a pg", "j_se", "cret b"]), "a [MASKED] b");
        assert_eq!(run(&["pgj_secret"], &["x pgj_secre", "t"]), "x [MASKED]");
    }

    #[test]
    fn keeps_partial_match_that_ends_differently() {
        assert_eq!(run(&["pgj_secret"], &["pgj_sec", "ond"]), "pgj_second");
        assert_eq!(run(&["pgj_secret"], &["ends with pgj_sec"]), "ends with pgj_sec");
    }

    #[test]
    fn masks_several_secrets_and_repeats() {
        assert_eq!(run(&["aaa1", "bbb2"], &["aaa1 bbb2 aaa1"]), "[MASKED] [MASKED] [MASKED]");
    }

    #[test]
    fn ignores_empty_secret() {
        assert_eq!(run(&[""], &["hello"]), "hello");
    }

    #[test]
    fn holds_back_only_possible_prefix() {
        let mut m = Masker::new(&["pgj_secret"]);
        assert_eq!(m.push(b"hello p"), b"hello ");
        assert_eq!(m.push(b"ony"), b"pony");
    }
}
