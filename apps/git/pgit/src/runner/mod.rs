mod api;
mod job;
mod log;
mod script;
mod service;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use anyhow::{Result, bail};

use crate::cli::RunnerCmd;
use crate::config::{self, Executor, RunnerConfig};
use api::{Poll, RunnerApi};
use job::Ctx;

/// Exit code when the server rejects the runner token. The systemd unit does not restart on it.
pub const EXIT_UNREGISTERED: i32 = 3;

pub fn run_command(cmd: RunnerCmd) -> Result<()> {
    match cmd {
        RunnerCmd::Register { url, token, name, labels, executor, config } => {
            register(&url, &token, name, labels, executor, config)
        }
        RunnerCmd::Run { config, concurrency } => {
            let path = config_path(config)?;
            let cfg = config::load_runner_config(&path)?;
            run(cfg, concurrency)
        }
        RunnerCmd::InstallService { config, output } => service::install(&config_path(config)?, &output),
    }
}

fn config_path(flag: Option<PathBuf>) -> Result<PathBuf> {
    match flag {
        Some(p) => Ok(p),
        None => config::default_runner_config_path(),
    }
}

fn hostname() -> String {
    std::fs::read_to_string("/proc/sys/kernel/hostname")
        .or_else(|_| std::fs::read_to_string("/etc/hostname"))
        .map(|h| h.trim().to_string())
        .ok()
        .filter(|h| !h.is_empty())
        .unwrap_or_else(|| "runner".into())
}

fn register(
    url: &str,
    token: &str,
    name: Option<String>,
    labels: Vec<String>,
    executor: Executor,
    config: Option<PathBuf>,
) -> Result<()> {
    let url = config::normalize_url(url)?;
    if !token.starts_with("pgrt_") {
        bail!("A registration token starts with pgrt_. Copy it from Settings, Runners.");
    }
    let path = config_path(config)?;
    let name = name.unwrap_or_else(hostname);
    let labels: Vec<String> = labels.into_iter().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect();
    let reg = RunnerApi::new(&url).register(token, &name, &labels, executor.as_str())?;
    let cfg = RunnerConfig {
        url,
        token: reg.token,
        id: reg.id,
        name: name.clone(),
        executor,
        labels,
        concurrency: 1,
        work_dir: None,
    };
    config::save_toml(&path, &cfg)?;
    println!("Registered runner {name} (id {}). Saved its token to {}.", reg.id, path.display());
    println!("Start it with: pgit runner run{}", config_flag(&path));
    println!("Or run it as a service: sudo pgit runner install-service{}", config_flag(&path));
    Ok(())
}

fn config_flag(path: &Path) -> String {
    match config::default_runner_config_path() {
        Ok(d) if d == path => String::new(),
        _ => format!(" --config {}", path.display()),
    }
}

/// Polls for jobs with `concurrency` workers until a signal or a rejected runner token.
pub fn run(mut cfg: RunnerConfig, concurrency: Option<usize>) -> Result<()> {
    let concurrency = concurrency.unwrap_or(cfg.concurrency).max(1);
    // The server shows this as the runner's number of job slots.
    cfg.concurrency = concurrency;
    let work_root = match &cfg.work_dir {
        Some(d) => d.clone(),
        None => config::default_work_dir()?,
    };
    std::fs::create_dir_all(&work_root)?;
    let shutdown = Arc::new(AtomicBool::new(false));
    watch_signals(shutdown.clone())?;

    eprintln!(
        "Runner {} ({} executor) polling {} with {concurrency} worker(s). Work folder: {}.",
        cfg.name,
        cfg.executor.as_str(),
        cfg.url,
        work_root.display()
    );
    let ctx = Arc::new(Ctx { api: RunnerApi::new(&cfg.url), cfg, work_root, shutdown });
    let fatal: Arc<Mutex<Option<String>>> = Arc::default();
    let workers: Vec<_> = (0..concurrency)
        .map(|_| {
            let ctx = ctx.clone();
            let fatal = fatal.clone();
            thread::spawn(move || worker(&ctx, &fatal))
        })
        .collect();
    for w in workers {
        let _ = w.join();
    }
    if let Some(msg) = fatal.lock().unwrap().take() {
        eprintln!("Error: {msg}");
        std::process::exit(EXIT_UNREGISTERED);
    }
    eprintln!("Runner stopped.");
    Ok(())
}

/// The first SIGINT or SIGTERM stops running jobs and ends the loop. A second one quits at once.
fn watch_signals(shutdown: Arc<AtomicBool>) -> Result<()> {
    use signal_hook::consts::{SIGINT, SIGTERM};
    let mut signals = signal_hook::iterator::Signals::new([SIGINT, SIGTERM])?;
    thread::spawn(move || {
        for _ in signals.forever() {
            if shutdown.swap(true, Ordering::SeqCst) {
                eprintln!("Second stop signal. Quitting now.");
                std::process::exit(130);
            }
            eprintln!(
                "Stopping: running jobs are stopped and reported. Waiting for open job requests (up to 25 s). \
                 Send the signal again to quit at once."
            );
        }
    });
    Ok(())
}

fn worker(ctx: &Ctx, fatal: &Mutex<Option<String>>) {
    let mut backoff = Duration::from_secs(1);
    while !ctx.shutdown.load(Ordering::SeqCst) {
        let asked = std::time::Instant::now();
        match ctx.api.request_job(&ctx.cfg.token, ctx.cfg.concurrency) {
            Ok(Poll::Job(job)) => {
                backoff = Duration::from_secs(1);
                // A job that arrives during shutdown still runs through run_job, which
                // stops it at once and reports it, so it does not stay "running".
                job::run_job(ctx, &job);
            }
            Ok(Poll::NoJob) => {
                backoff = Duration::from_secs(1);
                // A server that answers 204 at once, without holding the request, would make this a busy loop.
                if asked.elapsed() < Duration::from_millis(500) {
                    sleep_unless(&ctx.shutdown, Duration::from_secs(1));
                }
            }
            Ok(Poll::Unauthorized) => {
                *fatal.lock().unwrap() = Some(
                    "The server rejected the runner token. The runner was probably deleted. \
                     Register it again with pgit runner register."
                        .into(),
                );
                ctx.shutdown.store(true, Ordering::SeqCst);
                return;
            }
            Err(e) => {
                eprintln!("Could not ask {} for a job: {e:#}. Trying again in {}s.", ctx.cfg.url, backoff.as_secs());
                sleep_unless(&ctx.shutdown, backoff);
                backoff = (backoff * 2).min(Duration::from_secs(60));
            }
        }
    }
}

fn sleep_unless(flag: &AtomicBool, total: Duration) {
    let step = Duration::from_millis(200);
    let mut slept = Duration::ZERO;
    while slept < total && !flag.load(Ordering::SeqCst) {
        thread::sleep(step);
        slept += step;
    }
}
