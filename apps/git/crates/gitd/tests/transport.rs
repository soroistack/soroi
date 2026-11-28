//! gitd's git transport against a fake web app. The fake answers /internal/git/authorize with the same rules as
//! the real one for two users and two repos, so these tests cover gitd alone: smart HTTP, SSH, HEAD after a
//! first push, the push report, and that /internal never leaks through the public proxy.
//! Ported from the Go server's internal/gittransport/transport_test.go.

use std::convert::Infallible;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};

use bytes::Bytes;
use gitd::http::{Downloads, HttpState};
use gitd::internal_api::{InternalApi, SECRET_HEADER, http_client};
use http_body_util::{BodyExt, Full};
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response};
use hyper_util::rt::TokioIo;
use serde_json::{Value, json};
use tokio::net::TcpListener;

const SECRET: &str = "0123456789abcdef0123456789abcdef0123456789abcdef";

#[derive(Default)]
struct Seen {
    pushes: Vec<Value>,
    /// Requests that reached the fake without the secret. gitd must never forward one.
    without_secret: usize,
}

struct Fake {
    repos: PathBuf,
    alice_key: String,
    seen: Mutex<Seen>,
}

fn user(name: &str) -> Value {
    json!({ "id": format!("id-{name}"), "username": name })
}

fn deny(status: u16, message: &str) -> Value {
    json!({ "allow": false, "status": status, "message": message })
}

impl Fake {
    // alice owns alice/secret (private) and alice/open (public). bob can read alice/open only.
    fn authorize(&self, req: &Value) -> Value {
        let s = |k: &str| req.get(k).and_then(Value::as_str).unwrap_or("");
        let who = match (s("protocol"), s("username"), s("password"), s("keyFingerprint")) {
            ("ssh", _, _, fp) if fp == self.alice_key => Some("alice"),
            ("ssh", _, _, _) => return deny(401, "Authentication required"),
            (_, _, "", _) if req.get("password").is_none() => None,
            (_, _, "pgt_alice", _) | (_, "alice", "password1", _) => Some("alice"),
            (_, "bob", "password2", _) => Some("bob"),
            _ => return deny(401, "Authentication required"),
        };
        let repo = s("repo");
        if repo.is_empty() {
            return match who {
                Some(name) => json!({ "allow": true, "user": user(name), "repo": null }),
                None => deny(401, "Authentication required"),
            };
        }
        let (id, private) = match repo {
            "alice/secret" => (1, true),
            "alice/open" => (2, false),
            _ => {
                return if who.is_some() {
                    deny(404, "Repository not found")
                } else {
                    deny(401, "Authentication required")
                };
            }
        };
        let can_read = !private || who == Some("alice");
        if !can_read {
            return if who.is_some() {
                deny(404, "Repository not found")
            } else {
                deny(401, "Authentication required")
            };
        }
        if s("service") == "git-receive-pack" && who != Some("alice") {
            return if who.is_some() {
                deny(403, "You do not have write access")
            } else {
                deny(401, "Authentication required")
            };
        }
        let dir = self.repos.join(format!("{id}.git"));
        json!({ "allow": true, "user": who.map(user), "repo": { "id": id, "dir": dir } })
    }
}

async fn fake_web(fake: Arc<Fake>) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        loop {
            let (stream, _) = listener.accept().await.unwrap();
            let fake = fake.clone();
            tokio::spawn(async move {
                let service = service_fn(move |req: Request<Incoming>| {
                    let fake = fake.clone();
                    async move {
                        let has_secret = req.headers().get(SECRET_HEADER).is_some_and(|v| v == SECRET);
                        let path = req.uri().path().to_string();
                        let body = req.into_body().collect().await.unwrap().to_bytes();
                        let answer = if !has_secret {
                            fake.seen.lock().unwrap().without_secret += 1;
                            json!({ "page": path })
                        } else if path == "/internal/git/authorize" {
                            fake.authorize(&serde_json::from_slice(&body).unwrap())
                        } else {
                            fake.seen.lock().unwrap().pushes.push(serde_json::from_slice(&body).unwrap());
                            json!({ "ok": true })
                        };
                        Ok::<_, Infallible>(Response::new(Full::new(Bytes::from(answer.to_string()))))
                    }
                });
                let _ = http1::Builder::new().serve_connection(TokioIo::new(stream), service).await;
            });
        }
    });
    format!("http://{addr}")
}

struct Fixture {
    _tmp: tempfile::TempDir,
    work: PathBuf,
    repos: PathBuf,
    http: String,
    ssh_port: u16,
    key: PathBuf,
    fake: Arc<Fake>,
}

fn run_git(dir: &Path, key: &Path, ssh_port: u16, args: &[&str]) -> (bool, String) {
    let out = Command::new("git")
        .args(args)
        .current_dir(dir)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_AUTHOR_NAME", "Test")
        .env("GIT_AUTHOR_EMAIL", "t@example.com")
        .env("GIT_COMMITTER_NAME", "Test")
        .env("GIT_COMMITTER_EMAIL", "t@example.com")
        .env(
            "GIT_SSH_COMMAND",
            format!(
                "ssh -i {} -o IdentitiesOnly=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -p {ssh_port}",
                key.display()
            ),
        )
        .output()
        .unwrap();
    (out.status.success(), format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr)))
}

impl Fixture {
    fn git(&self, dir: &Path, args: &[&str]) -> (bool, String) {
        run_git(dir, &self.key, self.ssh_port, args)
    }

    fn must(&self, dir: &Path, args: &[&str]) -> String {
        let (ok, out) = self.git(dir, args);
        assert!(ok, "git {args:?} failed:\n{out}");
        out
    }

    fn url(&self, user: &str, secret: &str, path: &str) -> String {
        self.http.replace("http://", &format!("http://{user}:{secret}@")) + path
    }

    fn commit(&self, name: &str, branch: &str) -> PathBuf {
        let dir = self.work.join(name);
        self.must(&self.work, &["init", "-q", "-b", branch, dir.to_str().unwrap()]);
        std::fs::write(dir.join("README.md"), format!("# {name}\n")).unwrap();
        self.must(&dir, &["add", "."]);
        self.must(&dir, &["commit", "-q", "-m", "first"]);
        dir
    }

    fn head(&self, id: u32) -> String {
        std::fs::read_to_string(self.repos.join(format!("{id}.git/HEAD"))).unwrap().trim().to_string()
    }
}

async fn setup() -> Fixture {
    let tmp = tempfile::tempdir().unwrap();
    let work = tmp.path().join("work");
    let repos = tmp.path().join("repos");
    std::fs::create_dir_all(&work).unwrap();
    for id in [1, 2] {
        let dir = repos.join(format!("{id}.git"));
        assert!(Command::new("git").args(["init", "-q", "--bare", "-b", "main"]).arg(&dir).status().unwrap().success());
    }
    let key = tmp.path().join("id_ed25519");
    assert!(
        Command::new("ssh-keygen").args(["-q", "-t", "ed25519", "-N", "", "-f"]).arg(&key).status().unwrap().success()
    );
    let listed = Command::new("ssh-keygen").arg("-lf").arg(key.with_extension("pub")).output().unwrap();
    let fingerprint = String::from_utf8_lossy(&listed.stdout).split_whitespace().nth(1).unwrap().to_string();

    let fake = Arc::new(Fake { repos: repos.clone(), alice_key: fingerprint, seen: Mutex::default() });
    let api = InternalApi {
        client: http_client(),
        base: fake_web(fake.clone()).await.into(),
        secret: SECRET.into(),
        push_through: None,
    };

    let http_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let http = format!("http://{}", http_listener.local_addr().unwrap());
    let state = Arc::new(HttpState {
        api: api.clone(),
        downloads: Downloads { plaingit: None, pgit: None },
        forwarded_proto: "http",
    });
    tokio::spawn(gitd::http::serve(http_listener, state));

    let ssh_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let ssh_port = ssh_listener.local_addr().unwrap().port();
    let host_key = gitd::ssh::load_host_key(tmp.path()).unwrap();
    tokio::spawn(gitd::ssh::serve(ssh_listener, host_key, api));

    Fixture { _tmp: tmp, work, repos, http, ssh_port, key, fake }
}

// git runs as a child process and blocks, so the servers need their own threads.
fn runtime() -> tokio::runtime::Runtime {
    tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().unwrap()
}

#[test]
fn http_push_and_clone() {
    let rt = runtime();
    let f = rt.block_on(setup());
    let src = f.commit("src", "main");
    f.must(&src, &["push", "-q", &f.url("alice", "pgt_alice", "/alice/secret.git"), "main"]);

    f.must(&f.work, &["clone", "-q", &f.url("alice", "pgt_alice", "/alice/secret"), "byToken"]);
    f.must(&f.work, &["clone", "-q", &f.url("alice", "password1", "/alice/secret.git"), "byPassword"]);
    assert!(f.work.join("byToken/README.md").exists());

    let (ok, out) = f.git(&f.work, &["clone", "-q", &format!("{}/alice/secret.git", f.http), "anon"]);
    assert!(!ok, "anonymous clone of a private repo worked: {out}");
    let (ok, out) = f.git(&f.work, &["clone", "-q", &f.url("bob", "password2", "/alice/secret.git"), "bob"]);
    assert!(!ok, "bob cloned a private repo: {out}");
    let (ok, out) = f.git(&src, &["push", &f.url("alice", "pgt_wrong", "/alice/secret.git"), "main"]);
    assert!(!ok, "push with a wrong token worked: {out}");

    // The push was reported once, with alice as the pusher and the new main.
    let seen = f.fake.seen.lock().unwrap();
    assert_eq!(seen.pushes.len(), 1, "{:?}", seen.pushes);
    assert_eq!(seen.pushes[0]["repoId"], 1);
    assert_eq!(seen.pushes[0]["userId"], "id-alice");
    assert_eq!(seen.pushes[0]["changes"][0]["ref"], "refs/heads/main");
}

#[test]
fn public_repo_access() {
    let rt = runtime();
    let f = rt.block_on(setup());
    let src = f.commit("src", "main");
    f.must(&src, &["push", "-q", &f.url("alice", "pgt_alice", "/alice/open.git"), "main"]);
    f.must(&f.work, &["clone", "-q", &format!("{}/alice/open.git", f.http), "anon"]);

    std::fs::write(src.join("x.txt"), "x").unwrap();
    f.must(&src, &["add", "."]);
    f.must(&src, &["commit", "-q", "-m", "second"]);
    let (ok, out) = f.git(&src, &["push", &f.url("bob", "password2", "/alice/open.git"), "main"]);
    assert!(!ok, "bob pushed without write access: {out}");
    let (ok, out) = f.git(&src, &["push", &format!("{}/alice/open.git", f.http), "main"]);
    assert!(!ok, "an anonymous push worked: {out}");
}

#[test]
fn ssh_push_and_clone() {
    let rt = runtime();
    let f = rt.block_on(setup());
    let src = f.commit("src", "main");
    f.must(&src, &["push", "-q", "git@127.0.0.1:alice/secret.git", "main"]);
    f.must(&f.work, &["clone", "-q", "git@127.0.0.1:/alice/secret.git", "viaSSH"]);
    assert!(f.work.join("viaSSH/README.md").exists());
    let (ok, out) = f.git(&f.work, &["clone", "-q", "git@127.0.0.1:alice/nope.git", "missing"]);
    assert!(!ok, "clone of a missing repo worked: {out}");
}

#[test]
fn ssh_refuses_unknown_keys() {
    let rt = runtime();
    let f = rt.block_on(setup());
    let other = f.work.join("other_key");
    assert!(
        Command::new("ssh-keygen")
            .args(["-q", "-t", "ed25519", "-N", "", "-f"])
            .arg(&other)
            .status()
            .unwrap()
            .success()
    );
    let (ok, out) = run_git(&f.work, &other, f.ssh_port, &["clone", "-q", "git@127.0.0.1:alice/open.git", "x"]);
    assert!(!ok, "an unknown key cloned: {out}");
}

#[test]
fn first_push_without_main_sets_head() {
    let rt = runtime();
    let f = rt.block_on(setup());
    let dir = f.commit("m", "master");
    f.must(&dir, &["branch", "alpha"]);
    f.must(&dir, &["push", "-q", &f.url("alice", "pgt_alice", "/alice/secret.git"), "alpha", "master"]);
    assert_eq!(f.head(1), "ref: refs/heads/master");
}

#[test]
fn internal_api_is_not_reachable_through_gitd() {
    let rt = runtime();
    let f = rt.block_on(setup());
    rt.block_on(async {
        let client = http_client();
        for path in ["/internal/git/authorize", "/%69nternal/git/pushed", "//internal/git/authorize", "/alice/page"] {
            let req = Request::post(format!("{}{path}", f.http))
                .header(SECRET_HEADER, SECRET)
                .body(Full::new(Bytes::from("{}")).map_err(|never| match never {}).boxed())
                .unwrap();
            let res = client.request(req).await.unwrap();
            let expect = if path == "/alice/page" { 200 } else { 404 };
            assert_eq!(res.status().as_u16(), expect, "{path}");
        }
    });
    let seen = f.fake.seen.lock().unwrap();
    // Only the normal page reached the web app, and without the secret the client sent.
    assert_eq!(seen.without_secret, 1);
    assert!(seen.pushes.is_empty());
}
