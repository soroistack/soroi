//! gitd never opens the database. It asks the web app on its local port, with the per-start shared secret.

use std::path::PathBuf;
use std::sync::Arc;

use bytes::Bytes;
use http_body_util::{BodyExt, Full};
use hyper::Request;
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::TokioExecutor;
use serde::{Deserialize, Serialize};

use crate::refs::RefChange;

pub const SECRET_HEADER: &str = "x-plaingit-internal";

pub type HttpClient = Client<HttpConnector, http_body_util::combinators::BoxBody<Bytes, hyper::Error>>;

pub fn http_client() -> HttpClient {
    Client::builder(TokioExecutor::new()).build_http()
}

#[derive(Clone)]
pub struct InternalApi {
    pub client: HttpClient,
    /// The web app's local address, like http://127.0.0.1:41234.
    pub base: Arc<str>,
    pub secret: Arc<str>,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AuthorizeRequest {
    pub protocol: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub username: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub password: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key_fingerprint: Option<String>,
    /// "namespace/name". Without it the call only checks who the credentials belong to.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub repo: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service: Option<String>,
}

#[derive(Deserialize, Debug, Clone)]
pub struct User {
    pub id: String,
    pub username: String,
}

#[derive(Deserialize, Debug, Clone)]
pub struct Repo {
    pub id: i64,
    pub dir: PathBuf,
}

/// The web app's answer. When `allow` is false, `status` and `message` say what to tell the client.
#[derive(Deserialize, Debug)]
pub struct Decision {
    pub allow: bool,
    pub user: Option<User>,
    pub repo: Option<Repo>,
    #[serde(default)]
    pub status: u16,
    #[serde(default)]
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PushedRequest<'a> {
    repo_id: i64,
    user_id: Option<&'a str>,
    changes: &'a [RefChange],
}

impl InternalApi {
    async fn post<T: Serialize>(&self, path: &str, body: &T) -> anyhow::Result<Bytes> {
        let json = serde_json::to_vec(body)?;
        let req = Request::post(format!("{}{path}", self.base))
            .header("content-type", "application/json")
            .header(SECRET_HEADER, &*self.secret)
            .body(Full::new(Bytes::from(json)).map_err(|never| match never {}).boxed())?;
        let res = self.client.request(req).await?;
        let status = res.status();
        let body = res.into_body().collect().await?.to_bytes();
        if !status.is_success() {
            anyhow::bail!("{path} answered {status}");
        }
        Ok(body)
    }

    pub async fn authorize(&self, req: &AuthorizeRequest) -> anyhow::Result<Decision> {
        let body = self.post("/internal/git/authorize", req).await?;
        Ok(serde_json::from_slice(&body)?)
    }

    /// Tells the web app which refs a push changed. It runs what follows a push: merge requests, webhooks, pipelines.
    pub async fn pushed(&self, repo_id: i64, user_id: Option<&str>, changes: &[RefChange]) -> anyhow::Result<()> {
        self.post("/internal/git/pushed", &PushedRequest { repo_id, user_id, changes }).await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_both_decision_shapes() {
        let allowed: Decision = serde_json::from_str(
            r#"{"allow":true,"user":{"id":"u1","username":"alice"},"repo":{"id":3,"dir":"/data/repos/3.git"}}"#,
        )
        .unwrap();
        assert!(allowed.allow);
        assert_eq!(allowed.user.unwrap().username, "alice");
        assert_eq!(allowed.repo.unwrap().id, 3);
        let denied: Decision =
            serde_json::from_str(r#"{"allow":false,"status":404,"message":"Repository not found"}"#).unwrap();
        assert!(!denied.allow);
        assert_eq!(denied.status, 404);
    }
}
