//! Git smart HTTP: `info/refs`, `git-upload-pack` and `git-receive-pack`, streamed through system git.

use std::io;
use std::path::Path;
use std::pin::Pin;
use std::process::Stdio;

use async_compression::tokio::bufread::GzipDecoder;
use base64::Engine;
use bytes::Bytes;
use futures_util::{StreamExt, TryStreamExt};
use http_body_util::{BodyExt, StreamBody};
use hyper::body::{Frame, Incoming};
use hyper::{Method, Request, Response, StatusCode};
use tokio::io::{AsyncRead, AsyncReadExt, BufReader};
use tokio_util::io::{ReaderStream, StreamReader};

use crate::http::{Body, text};
use crate::internal_api::{AuthorizeRequest, InternalApi};
use crate::{gitcmd, push, push_through, refs};

#[derive(Debug, PartialEq, Eq)]
pub struct GitPath {
    pub namespace: String,
    pub repo: String,
    /// "info/refs", "git-upload-pack" or "git-receive-pack".
    pub action: &'static str,
}

/// Detects smart HTTP paths like /alice/app.git/info/refs. The ".git" suffix is optional.
pub fn parse_path(path: &str) -> Option<GitPath> {
    for action in ["info/refs", "git-upload-pack", "git-receive-pack"] {
        let Some(prefix) = path.strip_suffix(action).and_then(|p| p.strip_suffix('/')) else { continue };
        let parts: Vec<&str> = prefix.trim_matches('/').split('/').collect();
        if parts.len() != 2 || parts.iter().any(|p| p.is_empty()) {
            return None;
        }
        let repo = parts[1].strip_suffix(".git").unwrap_or(parts[1]);
        return Some(GitPath { namespace: parts[0].to_string(), repo: repo.to_string(), action });
    }
    None
}

pub fn service_allowed(service: &str) -> bool {
    service == "git-upload-pack" || service == "git-receive-pack"
}

fn basic_auth(req: &Request<Incoming>) -> Option<(String, String)> {
    let value = req.headers().get(hyper::header::AUTHORIZATION)?.to_str().ok()?;
    let (scheme, encoded) = value.split_once(' ')?;
    if !scheme.eq_ignore_ascii_case("basic") {
        return None;
    }
    let decoded = base64::engine::general_purpose::STANDARD.decode(encoded.trim()).ok()?;
    let decoded = String::from_utf8(decoded).ok()?;
    let (user, pass) = decoded.split_once(':')?;
    Some((user.to_string(), pass.to_string()))
}

fn ask_for_credentials() -> Response<Body> {
    let mut res = text(StatusCode::UNAUTHORIZED, "Authentication required");
    res.headers_mut().insert("www-authenticate", "Basic realm=\"PlainGit\"".parse().expect("static header"));
    res
}

fn query_service(req: &Request<Incoming>) -> String {
    req.uri().query().unwrap_or("").split('&').find_map(|pair| pair.strip_prefix("service=")).unwrap_or("").to_string()
}

pub async fn serve(req: Request<Incoming>, path: GitPath, api: &InternalApi) -> Response<Body> {
    let service = if path.action == "info/refs" { query_service(&req) } else { path.action.to_string() };
    if !service_allowed(&service) {
        return text(StatusCode::FORBIDDEN, "Only smart HTTP is supported");
    }
    let credentials = basic_auth(&req);
    let decision = api
        .authorize(&AuthorizeRequest {
            protocol: "http",
            username: credentials.as_ref().map(|c| c.0.clone()),
            password: credentials.as_ref().map(|c| c.1.clone()),
            repo: Some(format!("{}/{}", path.namespace, path.repo)),
            service: Some(service.clone()),
            fresh: path.action == "info/refs",
            ..Default::default()
        })
        .await;
    let decision = match decision {
        Ok(d) => d,
        Err(err) => {
            eprintln!("gitd: authorize: {err:#}");
            return text(StatusCode::SERVICE_UNAVAILABLE, "The server is starting. Try again.");
        }
    };
    if !decision.allow {
        if decision.status == 401 {
            return ask_for_credentials();
        }
        let status = StatusCode::from_u16(decision.status).unwrap_or(StatusCode::FORBIDDEN);
        return text(status, &decision.message);
    }
    let Some(repo) = decision.repo else {
        return text(StatusCode::NOT_FOUND, "Repository not found");
    };
    let protocol = req.headers().get("git-protocol").and_then(|v| v.to_str().ok()).map(str::to_string);

    if path.action == "info/refs" {
        return advertise(&repo.dir, &service, protocol.as_deref()).await;
    }
    if req.method() != Method::POST {
        return text(StatusCode::METHOD_NOT_ALLOWED, "Method not allowed");
    }
    let content_type = req.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("");
    if content_type != format!("application/x-{service}-request") {
        return text(StatusCode::BAD_REQUEST, "Wrong content type");
    }
    let gzip = req.headers().get("content-encoding").and_then(|v| v.to_str().ok()) == Some("gzip");

    let receiving = service == "git-receive-pack";
    let before = if receiving { Some(refs::snapshot(&repo.dir).await) } else { None };
    let args: Vec<String> = if receiving {
        push_through::receive_pack_args(api, &repo, &["--stateless-rpc", "."])
    } else {
        vec!["upload-pack".into(), "--stateless-rpc".into(), ".".into()]
    };
    let mut cmd = gitcmd::command(&repo.dir, &args.iter().map(String::as_str).collect::<Vec<_>>());
    if let Some(p) = &protocol {
        cmd.env("GIT_PROTOCOL", p);
    }
    let push_id = if receiving { push_through::configure(&mut cmd, api, &repo, decision.user.as_ref()) } else { None };
    cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(err) => {
            eprintln!("gitd: start git {service}: {err}");
            return text(StatusCode::INTERNAL_SERVER_ERROR, "Git error");
        }
    };
    let (Some(mut stdin), Some(stdout), Some(mut stderr)) =
        (child.stdin.take(), child.stdout.take(), child.stderr.take())
    else {
        return text(StatusCode::INTERNAL_SERVER_ERROR, "Git error");
    };

    let body = req.into_body().into_data_stream().map_err(io::Error::other);
    let raw = StreamReader::new(body);
    let mut input: Pin<Box<dyn AsyncRead + Send>> =
        if gzip { Box::pin(GzipDecoder::new(BufReader::new(raw))) } else { Box::pin(raw) };
    tokio::spawn(async move {
        let _ = tokio::io::copy(&mut input, &mut stdin).await;
    });
    let stderr_task = tokio::spawn(async move {
        let mut buf = String::new();
        let _ = (&mut stderr).take(64 * 1024).read_to_string(&mut buf).await;
        buf
    });

    // The response ends only after git exits and the push is reported, so a client that pushes and then
    // reads the repo sees the new HEAD and refs.
    let result_type = format!("application/x-{service}-result");
    let api = api.clone();
    let user = decision.user;
    let tail = futures_util::stream::once(async move {
        let status = child.wait().await;
        let errors = stderr_task.await.unwrap_or_default();
        if !matches!(&status, Ok(s) if s.success()) {
            eprintln!("gitd: git {service} failed: {}", errors.trim());
        }
        if let Some(before) = before {
            push::after_push(&api, &repo, user.as_ref(), &before, push_id.as_deref()).await;
        }
        None
    })
    .filter_map(|x: Option<io::Result<Bytes>>| async move { x });
    let stream = ReaderStream::new(stdout).chain(tail).map_ok(Frame::data);
    Response::builder()
        .header("content-type", result_type)
        .header("cache-control", "no-cache")
        .body(StreamBody::new(stream).boxed_unsync())
        .expect("valid response")
}

async fn advertise(dir: &Path, service: &str, protocol: Option<&str>) -> Response<Body> {
    let mut cmd = gitcmd::command(dir, &[&service["git-".len()..], "--stateless-rpc", "--advertise-refs", "."]);
    if let Some(p) = protocol {
        cmd.env("GIT_PROTOCOL", p);
    }
    let out = match cmd.output().await {
        Ok(out) if out.status.success() => out.stdout,
        Ok(out) => {
            eprintln!("gitd: advertise refs: {}", String::from_utf8_lossy(&out.stderr).trim());
            return text(StatusCode::INTERNAL_SERVER_ERROR, "Git error");
        }
        Err(err) => {
            eprintln!("gitd: advertise refs: {err}");
            return text(StatusCode::INTERNAL_SERVER_ERROR, "Git error");
        }
    };
    let mut body = Vec::with_capacity(out.len() + 40);
    // Protocol v2 starts with the capability list. Only v0 and v1 expect the service line first.
    if !protocol.unwrap_or("").contains("version=2") {
        let line = format!("# service={service}\n");
        body.extend_from_slice(format!("{:04x}{line}0000", line.len() + 4).as_bytes());
    }
    body.extend_from_slice(&out);
    Response::builder()
        .header("content-type", format!("application/x-{service}-advertisement"))
        .header("cache-control", "no-cache")
        .body(crate::http::full(Bytes::from(body)))
        .expect("valid response")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_git_paths() {
        assert_eq!(
            parse_path("/alice/app.git/info/refs"),
            Some(GitPath { namespace: "alice".into(), repo: "app".into(), action: "info/refs" })
        );
        assert_eq!(
            parse_path("/alice/app/git-receive-pack"),
            Some(GitPath { namespace: "alice".into(), repo: "app".into(), action: "git-receive-pack" })
        );
        assert_eq!(parse_path("/alice/app/tree/main"), None);
        assert_eq!(parse_path("/a/b/c/info/refs"), None);
        assert_eq!(parse_path("/info/refs"), None);
    }

    #[test]
    fn allows_only_the_two_git_services() {
        assert!(service_allowed("git-upload-pack"));
        assert!(service_allowed("git-receive-pack"));
        assert!(!service_allowed("git-upload-archive"));
        assert!(!service_allowed(""));
    }
}
