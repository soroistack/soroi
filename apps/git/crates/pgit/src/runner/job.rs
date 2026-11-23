use std::io::Read;
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};

use super::api::{Job, RunnerApi};
use super::log::JobLog;
use super::script::{authed_clone_url, build_script, container_name, docker_args, valid_env_name};
use crate::api::VERSION;
use crate::config::{Executor, RunnerConfig};

const DEFAULT_TIMEOUT: u64 = 3600;

/// What a worker needs to run jobs.
pub struct Ctx {
    pub api: RunnerApi,
    pub cfg: RunnerConfig,
    pub work_root: PathBuf,
    pub shutdown: Arc<AtomicBool>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Stop {
    Canceled,
    TimedOut,
    Shutdown,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Outcome {
    Exited(i32),
    Stopped(Stop),
}

/// Reasons to stop a running process.
struct Guard<'a> {
    log: &'a JobLog,
    deadline: Instant,
    shutdown: &'a AtomicBool,
}

impl Guard<'_> {
    fn check(&self) -> Option<Stop> {
        if self.log.cancel_requested() {
            Some(Stop::Canceled)
        } else if self.shutdown.load(Ordering::Relaxed) {
            Some(Stop::Shutdown)
        } else if Instant::now() >= self.deadline {
            Some(Stop::TimedOut)
        } else {
            None
        }
    }
}

/// Runs one job and reports its result. Never returns an error: every problem becomes
/// a failed job with the reason in its log.
pub fn run_job(ctx: &Ctx, job: &Job) {
    let started = Instant::now();
    let sha: String = job.sha.chars().take(8).collect();
    eprintln!("Job {}: started {} {} at {sha}.", job.id, job.repo.full_name, job.name);

    let sender = JobLog::start(ctx.api.clone(), job.id, job.token.clone(), &[&job.token, &ctx.cfg.token]);
    let log = sender.log().clone();
    let timeout = if job.timeout_seconds == 0 { DEFAULT_TIMEOUT } else { job.timeout_seconds };
    let guard = Guard { log: &log, deadline: started + Duration::from_secs(timeout), shutdown: &ctx.shutdown };
    log.line(&format!(
        "Job {} ({}, stage {}) of pipeline {} on {}.",
        job.id,
        job.name,
        job.stage,
        job.pipeline_id,
        job.git_ref.strip_prefix("refs/heads/").unwrap_or(&job.git_ref)
    ));
    log.line(&format!(
        "Running on runner {} with the {} executor (pgit {VERSION}).",
        ctx.cfg.name,
        ctx.cfg.executor.as_str()
    ));

    let workdir = ctx.work_root.join(format!("job-{}", job.id));
    let result = execute(ctx, job, &workdir, &log, &guard);
    if let Err(e) = remove_dir(&workdir) {
        log.line(&format!("Could not delete the work folder {}: {e}", workdir.display()));
    }

    let (state, code) = match result {
        Ok(Outcome::Exited(0)) => {
            log.line("\nJob succeeded.");
            ("success", 0)
        }
        Ok(Outcome::Exited(c)) => {
            log.line(&format!("\nJob failed: exit code {c}."));
            ("failed", c)
        }
        Ok(Outcome::Stopped(Stop::Canceled)) => {
            log.line("\nJob canceled.");
            ("canceled", -1)
        }
        Ok(Outcome::Stopped(Stop::TimedOut)) => {
            log.line(&format!("\nJob failed: it ran longer than the timeout of {timeout} seconds."));
            ("failed", -1)
        }
        Ok(Outcome::Stopped(Stop::Shutdown)) => {
            log.line("\nJob failed: the runner was stopped while the job ran.");
            ("failed", -1)
        }
        Err(e) => {
            log.line(&format!("\nJob failed: runner error: {e:#}"));
            ("failed", -1)
        }
    };
    sender.close();
    if let Err(e) = ctx.api.finish(job.id, &job.token, state, code) {
        eprintln!("Job {}: could not report the result: {e:#}", job.id);
    }
    eprintln!("Job {}: {state} (exit code {code}) after {}s.", job.id, started.elapsed().as_secs());
}

fn remove_dir(dir: &Path) -> std::io::Result<()> {
    match std::fs::remove_dir_all(dir) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        r => r,
    }
}

fn execute(ctx: &Ctx, job: &Job, workdir: &Path, log: &JobLog, guard: &Guard) -> Result<Outcome> {
    remove_dir(workdir).with_context(|| format!("could not clean {}", workdir.display()))?;
    std::fs::create_dir_all(workdir).with_context(|| format!("could not create {}", workdir.display()))?;

    log.line(&format!("Fetching {} at {}.", job.repo.full_name, job.sha));
    let url = authed_clone_url(&job.repo.clone_url, &job.token)?;
    let git_steps: [Vec<&str>; 3] = [
        vec!["init", "-q"],
        // An empty credential.helper keeps the job token out of any credential store.
        vec!["-c", "credential.helper=", "fetch", "-q", "--depth", "1", &url, &job.sha],
        vec!["-c", "advice.detachedHead=false", "checkout", "-q", "FETCH_HEAD"],
    ];
    for args in git_steps {
        let mut git = Command::new("git");
        git.args(args).current_dir(workdir).env("GIT_TERMINAL_PROMPT", "0");
        match run_process(git, log, guard, None).context("could not run git")? {
            Outcome::Exited(0) => {}
            Outcome::Exited(c) => {
                log.line(&format!("Could not fetch commit {}.", job.sha));
                return Ok(Outcome::Exited(c));
            }
            stopped => return Ok(stopped),
        }
    }

    let mut vars = Vec::new();
    for (k, v) in &job.variables {
        if valid_env_name(k) {
            vars.push((k.as_str(), v.as_str()));
        } else {
            log.line(&format!("Skipped variable {k:?}: the name is not a valid environment variable name."));
        }
    }
    let script = build_script(&job.script);
    match ctx.cfg.executor {
        Executor::Shell => {
            let mut sh = Command::new("sh");
            sh.arg("-ec").arg(&script).current_dir(workdir).envs(vars);
            run_process(sh, log, guard, None).context("could not run sh")
        }
        Executor::Docker => {
            let name = container_name(job.id);
            let mut docker = Command::new("docker");
            docker.args(docker_args(job, workdir, &name, &script)).envs(vars);
            // Killing the docker client does not stop the container.
            let remove = || {
                let _ = Command::new("docker")
                    .args(["rm", "-f", &name])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
            };
            run_process(docker, log, guard, Some(&remove)).context("could not run docker. Is it installed?")
        }
    }
}

fn kill_group(pid: u32) {
    // SAFETY: kill has no memory effects. A negative pid targets the process group.
    unsafe {
        libc::kill(-(pid as i32), libc::SIGKILL);
    }
}

/// Runs a command in its own process group, with stdout and stderr in the job log.
fn run_process(mut cmd: Command, log: &JobLog, guard: &Guard, on_kill: Option<&dyn Fn()>) -> Result<Outcome> {
    let (mut reader, writer) = std::io::pipe()?;
    cmd.stdin(Stdio::null()).stdout(writer.try_clone()?).stderr(writer).process_group(0);
    let mut child = cmd.spawn()?;
    // The command holds the write end of the pipe. Drop it so the reader sees EOF.
    drop(cmd);

    let (done_tx, done_rx) = mpsc::channel();
    let reader_log = log.clone();
    thread::spawn(move || {
        let mut buf = [0u8; 8192];
        while let Ok(n) = reader.read(&mut buf) {
            if n == 0 {
                break;
            }
            reader_log.write(&buf[..n]);
        }
        let _ = done_tx.send(());
    });

    let outcome = loop {
        if let Some(status) = child.try_wait()? {
            break Outcome::Exited(status.code().unwrap_or_else(|| 128 + status.signal().unwrap_or(0)));
        }
        if let Some(stop) = guard.check() {
            kill_group(child.id());
            if let Some(f) = on_kill {
                f();
            }
            let _ = child.wait();
            break Outcome::Stopped(stop);
        }
        thread::sleep(Duration::from_millis(100));
    };
    // Background processes of the script would keep running and hold the pipe open.
    kill_group(child.id());
    if done_rx.recv_timeout(Duration::from_secs(5)).is_err() {
        log.line("Some output may be missing: a process outside the job kept the output open.");
    }
    Ok(outcome)
}
