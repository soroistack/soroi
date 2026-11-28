use std::collections::BTreeMap;
use std::time::Duration;

use anyhow::{Result, anyhow, bail};
use serde::Deserialize;
use serde_json::json;
use ureq::Agent;

use crate::api::{VERSION, agent, error_text};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub id: i64,
    pub token: String,
    #[serde(default)]
    pub pipeline_id: i64,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub stage: String,
    #[serde(default)]
    pub image: String,
    #[serde(default)]
    pub script: Vec<String>,
    #[serde(default)]
    pub variables: BTreeMap<String, String>,
    pub repo: JobRepo,
    pub sha: String,
    #[serde(default, rename = "ref")]
    pub git_ref: String,
    #[serde(default)]
    pub timeout_seconds: u64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobRepo {
    pub full_name: String,
    pub clone_url: String,
}

#[derive(Debug, Deserialize)]
pub struct Registered {
    pub id: i64,
    pub token: String,
}

pub enum Poll {
    Job(Box<Job>),
    NoJob,
    /// The runner token is no longer valid.
    Unauthorized,
}

pub enum LogReply {
    Ok {
        cancel: bool,
    },
    /// A 4xx answer. Trying again will not help.
    Gone(String),
    /// A network error or 5xx answer.
    Retry(String),
}

/// HTTP calls of the runner protocol.
#[derive(Clone)]
pub struct RunnerApi {
    base: String,
    /// Holds the long poll open for 25 seconds, plus a margin.
    poll_agent: Agent,
    agent: Agent,
}

impl RunnerApi {
    pub fn new(base: &str) -> RunnerApi {
        RunnerApi {
            base: base.trim_end_matches('/').to_string(),
            poll_agent: agent(Duration::from_secs(45)),
            agent: agent(Duration::from_secs(30)),
        }
    }

    fn url(&self, path: &str) -> String {
        format!("{}/api/v1{path}", self.base)
    }

    pub fn register(&self, token: &str, name: &str, labels: &[String], executor: &str) -> Result<Registered> {
        let body = json!({ "token": token, "name": name, "labels": labels, "executor": executor, "version": VERSION });
        let mut resp = self
            .agent
            .post(&self.url("/runners/register"))
            .send_json(&body)
            .map_err(|e| anyhow!("Could not reach {}: {e}", self.base))?;
        match resp.status().as_u16() {
            200 | 201 => Ok(resp.body_mut().read_json()?),
            401 => bail!("The server rejected the registration token. Copy it again from Settings, Runners."),
            _ => bail!("Registration failed: {}", error_text(&mut resp)),
        }
    }

    pub fn request_job(&self, runner_token: &str, concurrency: usize) -> Result<Poll> {
        let mut resp = self
            .poll_agent
            .post(&self.url("/runner/jobs/request"))
            .header("Authorization", &format!("Bearer {runner_token}"))
            .send_json(json!({ "version": VERSION, "concurrency": concurrency }))?;
        match resp.status().as_u16() {
            200 => {
                let job: Job = resp.body_mut().with_config().limit(64 << 20).read_json()?;
                Ok(Poll::Job(Box::new(job)))
            }
            204 => Ok(Poll::NoJob),
            401 => Ok(Poll::Unauthorized),
            _ => bail!("{}", error_text(&mut resp)),
        }
    }

    pub fn send_log(&self, job_id: i64, job_token: &str, chunk: &[u8]) -> LogReply {
        let resp = self
            .agent
            .post(&self.url(&format!("/runner/jobs/{job_id}/log")))
            .header("Authorization", &format!("Bearer {job_token}"))
            .content_type("text/plain")
            .send(chunk);
        let mut resp = match resp {
            Ok(r) => r,
            Err(e) => return LogReply::Retry(e.to_string()),
        };
        let status = resp.status().as_u16();
        if status >= 500 {
            return LogReply::Retry(error_text(&mut resp));
        }
        if status >= 400 {
            return LogReply::Gone(error_text(&mut resp));
        }
        #[derive(Deserialize)]
        struct Reply {
            #[serde(default)]
            cancel: bool,
        }
        let cancel = resp.body_mut().read_json::<Reply>().map(|r| r.cancel).unwrap_or(false);
        LogReply::Ok { cancel }
    }

    /// Reports the result. Network errors are retried, because a lost finish leaves
    /// the job running on the server.
    pub fn finish(&self, job_id: i64, job_token: &str, state: &str, exit_code: i32) -> Result<()> {
        let body = json!({ "state": state, "exitCode": exit_code });
        let mut wait = Duration::from_secs(1);
        let mut tries = 0;
        loop {
            tries += 1;
            let resp = self
                .agent
                .post(&self.url(&format!("/runner/jobs/{job_id}/finish")))
                .header("Authorization", &format!("Bearer {job_token}"))
                .send_json(&body);
            let err = match resp {
                Ok(r) if r.status().as_u16() < 300 => return Ok(()),
                Ok(mut r) if r.status().as_u16() < 500 => bail!("the server refused it: {}", error_text(&mut r)),
                Ok(mut r) => error_text(&mut r),
                Err(e) => e.to_string(),
            };
            if tries >= 10 {
                bail!("gave up after {tries} tries: {err}");
            }
            eprintln!("Job {job_id}: could not report the result ({err}). Trying again in {}s.", wait.as_secs());
            std::thread::sleep(wait);
            wait = (wait * 2).min(Duration::from_secs(60));
        }
    }
}
