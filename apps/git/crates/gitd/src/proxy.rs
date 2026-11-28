//! Forwards a request to the web app. Upgrades pass through, so Vite's hot reload works in dev mode.

use std::net::SocketAddr;

use http_body_util::BodyExt;
use hyper::body::Incoming;
use hyper::header::{HeaderMap, HeaderValue};
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::TokioIo;

use crate::http::{Body, text};
use crate::internal_api::{InternalApi, SECRET_HEADER};

const HOP_BY_HOP: &[&str] = &[
    "connection",
    "keep-alive",
    "proxy-connection",
    "proxy-authenticate",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
];

fn is_upgrade(headers: &HeaderMap) -> bool {
    headers.contains_key(hyper::header::UPGRADE)
        && headers
            .get(hyper::header::CONNECTION)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| v.to_ascii_lowercase().contains("upgrade"))
}

fn strip_hop_by_hop(headers: &mut HeaderMap, keep_upgrade: bool) {
    for name in HOP_BY_HOP {
        if keep_upgrade && (*name == "connection" || *name == "upgrade") {
            continue;
        }
        headers.remove(*name);
    }
}

pub async fn forward(mut req: Request<Incoming>, peer: SocketAddr, api: &InternalApi, proto: &str) -> Response<Body> {
    let path_and_query = req.uri().path_and_query().map(|p| p.as_str()).unwrap_or("/");
    let Ok(uri) = format!("{}{path_and_query}", api.base).parse::<hyper::Uri>() else {
        return text(StatusCode::BAD_REQUEST, "Bad request");
    };
    let upgrade = is_upgrade(req.headers());
    let client_upgrade = upgrade.then(|| hyper::upgrade::on(&mut req));

    let (mut parts, body) = req.into_parts();
    parts.uri = uri;
    strip_hop_by_hop(&mut parts.headers, upgrade);
    // Only gitd itself may send the internal secret. The web app also trusts these forwarded headers.
    parts.headers.remove(SECRET_HEADER);
    parts.headers.remove("x-forwarded-host");
    if let Ok(ip) = HeaderValue::from_str(&peer.ip().to_string()) {
        parts.headers.insert("x-forwarded-for", ip);
    }
    parts.headers.insert("x-forwarded-proto", HeaderValue::from_str(proto).unwrap_or(HeaderValue::from_static("http")));

    let mut res = match api.client.request(Request::from_parts(parts, body.boxed())).await {
        Ok(res) => res,
        Err(err) => {
            eprintln!("gitd: proxy: {err}");
            return text(StatusCode::BAD_GATEWAY, "The web app is not running yet. Try again in a moment.");
        }
    };
    if res.status() == StatusCode::SWITCHING_PROTOCOLS
        && let Some(client_upgrade) = client_upgrade
    {
        let server_upgrade = hyper::upgrade::on(&mut res);
        tokio::spawn(async move {
            if let (Ok(client), Ok(server)) = (client_upgrade.await, server_upgrade.await) {
                let _ = tokio::io::copy_bidirectional(&mut TokioIo::new(client), &mut TokioIo::new(server)).await;
            }
        });
    } else {
        strip_hop_by_hop(res.headers_mut(), false);
    }
    res.map(|b| b.map_err(std::io::Error::other).boxed_unsync())
}
