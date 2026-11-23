//! Runs the pgit binary against a mock PlainGit server.

use std::collections::VecDeque;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{Value, json};

const JOB_TOKEN: &str = "pgj_jobtoken";
const RUNNER_TOKEN: &str = "pgr_runner";

#[derive(Clone, Debug)]
struct Req {
    method: String,
    url: String,
    body: String,
}

struct Mock {
    base: String,
    reqs: Arc<Mutex<Vec<Req>>>,
    jobs: Arc<Mutex<VecDeque<Value>>>,
}

impl Mock {
    /// Starts the server. Jobs in `cancel_ids` get `cancel: true` on their first log upload.
    fn start(cancel_ids: Vec<i64>) -> Mock {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let base = format!("http://{}", server.server_addr().to_ip().unwrap());
        let reqs: Arc<Mutex<Vec<Req>>> = Arc::default();
        let jobs: Arc<Mutex<VecDeque<Value>>> = Arc::default();
        let (recorded, queue) = (reqs.clone(), jobs.clone());
        thread::spawn(move || {
            for req in server.incoming_requests() {
                let (recorded, queue, cancel_ids) = (recorded.clone(), queue.clone(), cancel_ids.clone());
                thread::spawn(move || handle(req, &recorded, &queue, &cancel_ids));
            }
        });
        Mock { base, reqs, jobs }
    }

    fn add_job(&self, id: i64, sha: &str, script: &[&str], timeout: u64) {
        let job = json!({
            "id": id, "token": JOB_TOKEN, "pipelineId": 5, "name": format!("job{id}"), "stage": "test",
            "image": "", "script": script, "variables": { "CI": "true", "MY_VAR": "x1" },
            "repo": { "fullName": "kaarel/shop", "cloneUrl": format!("{}/kaarel/shop.git", self.base) },
            "sha": sha, "ref": "refs/heads/main", "timeoutSeconds": timeout
        });
        self.jobs.lock().unwrap().push_back(job);
    }

    fn reqs(&self) -> Vec<Req> {
        self.reqs.lock().unwrap().clone()
    }

    fn finish_of(&self, job: i64) -> Option<Value> {
        let url = format!("/api/v1/runner/jobs/{job}/finish");
        self.reqs().iter().find(|r| r.url == url).map(|r| serde_json::from_str(&r.body).unwrap())
    }

    fn log_of(&self, job: i64) -> String {
        let url = format!("/api/v1/runner/jobs/{job}/log");
        self.reqs().iter().filter(|r| r.url == url).map(|r| r.body.as_str()).collect()
    }
}

fn handle(mut req: tiny_http::Request, recorded: &Mutex<Vec<Req>>, jobs: &Mutex<VecDeque<Value>>, cancel_ids: &[i64]) {
    let mut body = String::new();
    req.as_reader().read_to_string(&mut body).unwrap();
    let auth =
        req.headers().iter().find(|h| h.field.equiv("Authorization")).map(|h| h.value.to_string()).unwrap_or_default();
    let url = req.url().to_string();
    let method = req.method().to_string();
    recorded.lock().unwrap().push(Req { method: method.clone(), url: url.clone(), body: body.clone() });

    let reply = |status: u16, v: Value| {
        let header = tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap();
        tiny_http::Response::from_string(v.to_string()).with_status_code(status).with_header(header)
    };
    let path = url.split('?').next().unwrap();
    let resp = match (method.as_str(), path) {
        ("GET", "/api/v1/user") if auth == "Bearer pgt_good" => {
            reply(200, json!({ "username": "kaarel", "isAdmin": true }))
        }
        ("GET", "/api/v1/repos") if auth == "Bearer pgt_good" => {
            reply(200, json!([{ "fullName": "kaarel/shop", "isPrivate": true, "description": "Web shop" }]))
        }
        ("GET", "/api/v1/repos/kaarel/shop/jobs/12/log") => {
            let (text, state) = match url.split("offset=").nth(1) {
                Some("0") => ("line1\n", "running"),
                Some("6") => ("line2\n", "running"),
                _ => ("", "success"),
            };
            let header = tiny_http::Header::from_bytes("X-Job-State", state).unwrap();
            tiny_http::Response::from_string(text).with_header(header)
        }
        ("GET", _) => reply(401, json!({ "error": "bad token" })),
        ("POST", "/api/v1/runners/register") => {
            let b: Value = serde_json::from_str(&body).unwrap();
            if b["token"] == "pgrt_reg" {
                reply(201, json!({ "id": 7, "token": RUNNER_TOKEN }))
            } else {
                reply(401, json!({ "error": "invalid registration token" }))
            }
        }
        ("POST", "/api/v1/runner/jobs/request") => {
            assert_eq!(auth, format!("Bearer {RUNNER_TOKEN}"));
            let next = jobs.lock().unwrap().pop_front();
            match next {
                Some(job) => reply(200, job),
                None => {
                    // A short stand-in for the 25 second long poll.
                    thread::sleep(Duration::from_millis(300));
                    tiny_http::Response::from_string("").with_status_code(204)
                }
            }
        }
        ("POST", p) if p.starts_with("/api/v1/runner/jobs/") => {
            assert_eq!(auth, format!("Bearer {JOB_TOKEN}"));
            let id: i64 = p.split('/').nth(5).unwrap().parse().unwrap();
            reply(200, json!({ "cancel": cancel_ids.contains(&id) }))
        }
        _ => reply(404, json!({ "error": "not found" })),
    };
    let _ = req.respond(resp);
}

fn tmp(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("pgit-it-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn git(dir: &Path, args: &[&str]) -> String {
    let out = Command::new("git")
        .args(["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "init.defaultBranch=main"])
        .args(args)
        .current_dir(dir)
        .output()
        .unwrap();
    assert!(out.status.success(), "git {args:?}: {}", String::from_utf8_lossy(&out.stderr));
    String::from_utf8(out.stdout).unwrap().trim().to_string()
}

/// A bare repo with one commit. Returns its path and the commit SHA.
fn make_repo(root: &Path) -> (PathBuf, String) {
    let src = root.join("src");
    std::fs::create_dir_all(&src).unwrap();
    git(&src, &["init", "-q"]);
    std::fs::write(src.join("README"), "hello from repo\n").unwrap();
    git(&src, &["add", "README"]);
    git(&src, &["commit", "-q", "-m", "first"]);
    let sha = git(&src, &["rev-parse", "HEAD"]);
    git(root, &["clone", "-q", "--bare", "src", "bare.git"]);
    let bare = root.join("bare.git");
    git(&bare, &["config", "uploadpack.allowAnySHA1InWant", "true"]);
    (bare, sha)
}

fn pgit(home: &Path) -> Command {
    let mut cmd = Command::new(env!("CARGO_BIN_EXE_pgit"));
    cmd.env("HOME", home).env_remove("XDG_CONFIG_HOME").env_remove("XDG_CACHE_HOME");
    cmd
}

/// Starts `pgit runner run`. The clone URL is mapped to the local bare repo with
/// git's insteadOf, so the mock server does not have to speak git.
fn start_runner(home: &Path, config: &Path, mock: &Mock, bare: &Path) -> Child {
    let clone_url = format!("{}/kaarel/shop.git", mock.base).replace("http://", &format!("http://ci-job:{JOB_TOKEN}@"));
    pgit(home)
        .args(["runner", "run", "--config"])
        .arg(config)
        .env("GIT_CONFIG_COUNT", "1")
        .env("GIT_CONFIG_KEY_0", format!("url.file://{}.insteadOf", bare.display()))
        .env("GIT_CONFIG_VALUE_0", clone_url)
        .stdout(Stdio::null())
        .stderr(Stdio::inherit())
        .spawn()
        .unwrap()
}

fn register(home: &Path, mock: &Mock, config: &Path) {
    let out = pgit(home)
        .args(["runner", "register", "--url", &mock.base, "--token", "pgrt_reg", "--name", "t1"])
        .args(["--labels", "shell,linux", "--executor", "shell", "--config"])
        .arg(config)
        .output()
        .unwrap();
    assert!(out.status.success(), "register: {}", String::from_utf8_lossy(&out.stderr));
}

fn wait_for(what: &str, timeout: Duration, mut cond: impl FnMut() -> bool) {
    let start = Instant::now();
    while !cond() {
        assert!(start.elapsed() < timeout, "timed out waiting for {what}");
        thread::sleep(Duration::from_millis(50));
    }
}

fn sigterm(child: &Child) {
    unsafe { libc::kill(child.id() as i32, libc::SIGTERM) };
}

fn wait_exit(child: &mut Child, timeout: Duration) -> std::process::ExitStatus {
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait().unwrap() {
            return status;
        }
        if start.elapsed() > timeout {
            let _ = child.kill();
            panic!("runner did not exit in time");
        }
        thread::sleep(Duration::from_millis(50));
    }
}

#[test]
fn runner_registers_runs_jobs_and_stops_on_sigterm() {
    let root = tmp("runner");
    let home = root.join("home");
    let (bare, sha) = make_repo(&root);
    let mock = Mock::start(vec![4]);
    mock.add_job(1, &sha, &["cat README", "echo token=pgj_jobtoken", "echo var=$MY_VAR"], 60);
    mock.add_job(2, &sha, &["echo before", "exit 3", "echo after"], 60);
    mock.add_job(3, &sha, &["sleep 30"], 1);
    mock.add_job(4, &sha, &["echo started", "sleep 30"], 60);

    let config = root.join("etc").join("runner.toml");
    register(&home, &mock, &config);
    let mode = std::fs::metadata(&config).unwrap().permissions().mode() & 0o777;
    assert_eq!(mode, 0o600);
    let saved = std::fs::read_to_string(&config).unwrap();
    assert!(saved.contains(RUNNER_TOKEN), "{saved}");
    let reg = mock.reqs().into_iter().find(|r| r.url == "/api/v1/runners/register").unwrap();
    let reg: Value = serde_json::from_str(&reg.body).unwrap();
    assert_eq!(reg["labels"], json!(["shell", "linux"]));
    assert_eq!(reg["executor"], "shell");

    let started = Instant::now();
    let mut runner = start_runner(&home, &config, &mock, &bare);
    wait_for("job 4 to finish", Duration::from_secs(30), || mock.finish_of(4).is_some());
    // Job 3 times out after 1 s and job 4 is canceled, so neither waits for its sleep 30.
    assert!(started.elapsed() < Duration::from_secs(20));

    let log1 = mock.log_of(1);
    assert_eq!(mock.finish_of(1).unwrap(), json!({ "state": "success", "exitCode": 0 }), "log: {log1}");
    assert!(log1.contains("$ cat README\nhello from repo\n"), "{log1}");
    assert!(log1.contains("token=[MASKED]"), "{log1}");
    assert!(log1.contains("var=x1"), "{log1}");

    let log2 = mock.log_of(2);
    assert_eq!(mock.finish_of(2).unwrap(), json!({ "state": "failed", "exitCode": 3 }), "log: {log2}");
    assert!(log2.contains("before") && !log2.contains("$ echo after"), "{log2}");

    let log3 = mock.log_of(3);
    assert_eq!(mock.finish_of(3).unwrap()["state"], "failed", "log: {log3}");
    assert!(log3.contains("timeout of 1 seconds"), "{log3}");

    assert_eq!(mock.finish_of(4).unwrap()["state"], "canceled", "log: {}", mock.log_of(4));

    for r in mock.reqs() {
        assert!(!r.body.contains(JOB_TOKEN), "job token leaked in {} {}", r.method, r.url);
    }

    sigterm(&runner);
    let status = wait_exit(&mut runner, Duration::from_secs(10));
    assert!(status.success(), "runner exit: {status:?}");

    let builds = home.join(".cache/pgit/builds");
    assert_eq!(std::fs::read_dir(&builds).unwrap().count(), 0, "work folders left in {}", builds.display());
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn sigterm_during_a_job_reports_it_before_exit() {
    let root = tmp("sigterm");
    let home = root.join("home");
    let (bare, sha) = make_repo(&root);
    let mock = Mock::start(Vec::new());
    mock.add_job(9, &sha, &["echo started", "sleep 30"], 60);
    let config = root.join("runner.toml");
    register(&home, &mock, &config);

    let mut runner = start_runner(&home, &config, &mock, &bare);
    wait_for("job output", Duration::from_secs(15), || mock.log_of(9).contains("started\n"));
    sigterm(&runner);
    let status = wait_exit(&mut runner, Duration::from_secs(10));
    assert!(status.success(), "runner exit: {status:?}");

    let log = mock.log_of(9);
    assert_eq!(mock.finish_of(9).unwrap()["state"], "failed", "log: {log}");
    assert!(log.contains("runner was stopped"), "{log}");
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn login_saves_config_and_repo_list_prints_table() {
    let home = tmp("login");
    let mock = Mock::start(Vec::new());

    let out = pgit(&home).args(["login", "--url", &mock.base, "--token", "pgt_wrong"]).output().unwrap();
    assert!(!out.status.success());
    assert!(String::from_utf8_lossy(&out.stderr).contains("bad token"));

    let out = pgit(&home).args(["repo", "list"]).output().unwrap();
    assert!(String::from_utf8_lossy(&out.stderr).contains("Run pgit login"));

    let out = pgit(&home).args(["login", "--url", &format!("{}/", mock.base), "--token", "pgt_good"]).output().unwrap();
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    assert!(String::from_utf8_lossy(&out.stdout).contains("as kaarel"));
    let config = home.join(".config/pgit/config.toml");
    assert_eq!(std::fs::metadata(&config).unwrap().permissions().mode() & 0o777, 0o600);

    let out = pgit(&home).args(["repo", "list"]).output().unwrap();
    let stdout = String::from_utf8_lossy(&out.stdout);
    assert!(stdout.starts_with("NAME"), "{stdout}");
    assert!(stdout.contains("kaarel/shop  private     Web shop"), "{stdout}");

    let out = pgit(&home).args(["repo", "list", "--json"]).output().unwrap();
    let v: Value = serde_json::from_slice(&out.stdout).unwrap();
    assert_eq!(v[0]["fullName"], "kaarel/shop");

    let out = pgit(&home).args(["job", "log", "12", "--follow", "-R", "kaarel/shop"]).output().unwrap();
    assert_eq!(String::from_utf8_lossy(&out.stdout), "line1\nline2\n");
    assert!(String::from_utf8_lossy(&out.stderr).contains("Job 12 ended: success."));

    let out = pgit(&home).arg("logout").output().unwrap();
    assert!(out.status.success());
    assert!(!config.exists());
    std::fs::remove_dir_all(home).unwrap();
}
