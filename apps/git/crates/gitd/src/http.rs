//! The public HTTP listener. Git smart HTTP and the binary downloads are served here. Every other request goes to
//! the web app, except /internal/, which only gitd may call.

use std::convert::Infallible;
use std::io;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

use bytes::Bytes;
use futures_util::TryStreamExt;
use http_body_util::combinators::UnsyncBoxBody;
use http_body_util::{BodyExt, Full, StreamBody};
use hyper::body::{Frame, Incoming};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use tokio::net::TcpListener;
use tokio_util::io::ReaderStream;

use crate::internal_api::InternalApi;
use crate::{proxy, smart_http};

pub type Body = UnsyncBoxBody<Bytes, io::Error>;

pub fn full(bytes: impl Into<Bytes>) -> Body {
    Full::new(bytes.into()).map_err(|never| match never {}).boxed_unsync()
}

pub fn text(status: StatusCode, message: &str) -> Response<Body> {
    Response::builder()
        .status(status)
        .header("content-type", "text/plain; charset=utf-8")
        .header("x-content-type-options", "nosniff")
        .body(full(format!("{message}\n")))
        .expect("valid response")
}

pub struct Downloads {
    /// This binary, offered at /download/plaingit.
    pub plaingit: Option<PathBuf>,
    /// The pgit CLI, offered at /download/pgit when the server has one.
    pub pgit: Option<PathBuf>,
}

pub struct HttpState {
    pub api: InternalApi,
    pub downloads: Downloads,
    pub forwarded_proto: &'static str,
}

pub async fn serve(listener: TcpListener, state: Arc<HttpState>) {
    loop {
        let (stream, peer) = match listener.accept().await {
            Ok(conn) => conn,
            Err(err) => {
                eprintln!("gitd: accept: {err}");
                continue;
            }
        };
        let state = state.clone();
        tokio::spawn(async move {
            let service = service_fn(move |req| {
                let state = state.clone();
                async move { Ok::<_, Infallible>(route(req, peer, &state).await) }
            });
            let conn = http1::Builder::new().serve_connection(TokioIo::new(stream), service).with_upgrades();
            if let Err(err) = conn.await
                && !err.is_incomplete_message()
            {
                eprintln!("gitd: http connection: {err}");
            }
        });
    }
}

async fn route(req: Request<Incoming>, peer: SocketAddr, state: &HttpState) -> Response<Body> {
    let path = req.uri().path().to_string();
    if let Some(git) = smart_http::parse_path(&path) {
        return smart_http::serve(req, git, &state.api).await;
    }
    if is_internal_path(&path) {
        return text(StatusCode::NOT_FOUND, "Not found");
    }
    match path.as_str() {
        "/download/plaingit" => return download(&state.downloads.plaingit, "plaingit").await,
        "/download/pgit" => return download(&state.downloads.pgit, "pgit").await,
        _ => {}
    }
    proxy::forward(req, peer, &state.api, state.forwarded_proto).await
}

/// The internal API is for gitd only. Public requests to it never reach the web app. The check decodes the
/// path and drops empty and dot segments first, so "/%69nternal" or "//internal" cannot slip past it.
/// The web app also checks the per-start secret, which gitd strips from proxied requests.
pub fn is_internal_path(path: &str) -> bool {
    let bytes = path.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = |b: u8| (b as char).to_digit(16);
        if bytes[i] == b'%'
            && let (Some(hi), Some(lo)) =
                (bytes.get(i + 1).and_then(|b| hex(*b)), bytes.get(i + 2).and_then(|b| hex(*b)))
        {
            decoded.push((hi * 16 + lo) as u8);
            i += 3;
            continue;
        }
        decoded.push(bytes[i]);
        i += 1;
    }
    let decoded = String::from_utf8_lossy(&decoded).to_ascii_lowercase();
    let first = decoded.split(['/', '\\']).find(|s| !s.is_empty() && *s != "." && *s != "..");
    first == Some("internal")
}

async fn download(file: &Option<PathBuf>, name: &str) -> Response<Body> {
    let Some(path) = file else { return text(StatusCode::NOT_FOUND, "Not found") };
    let Ok(f) = tokio::fs::File::open(path).await else { return text(StatusCode::NOT_FOUND, "Not found") };
    let len = f.metadata().await.map(|m| m.len()).unwrap_or(0);
    let arch = match std::env::consts::ARCH {
        "x86_64" => "amd64",
        "aarch64" => "arm64",
        other => other,
    };
    let body = StreamBody::new(ReaderStream::new(f).map_ok(Frame::data)).boxed_unsync();
    Response::builder()
        .header("content-type", "application/octet-stream")
        .header("content-length", len)
        .header("content-disposition", format!("attachment; filename=\"{name}-{}-{arch}\"", std::env::consts::OS))
        .body(body)
        .expect("valid response")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn internal_paths_stay_private() {
        assert!(is_internal_path("/internal/git/authorize"));
        assert!(is_internal_path("/INTERNAL/git/pushed"));
        assert!(is_internal_path("/internal"));
        assert!(is_internal_path("//internal/git/authorize"));
        assert!(is_internal_path("/%69nternal/git/authorize"));
        assert!(is_internal_path("/./internal/git/authorize"));
        assert!(!is_internal_path("/internals/app"));
        assert!(!is_internal_path("/alice/internal"));
    }
}
