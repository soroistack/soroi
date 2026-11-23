use std::io::Write;
use std::time::Duration;

use anyhow::Result;
use serde_json::{Value, json};

use super::output::{ago, duration, n, print_json, print_table, s, short_ref, short_sha};
use super::{JobCmd, PipelineCmd};
use crate::api::Client;
use crate::git;

pub fn run(repo_flag: Option<&str>, cmd: PipelineCmd) -> Result<()> {
    let repo = git::resolve_repo(repo_flag)?;
    let client = Client::from_config()?;
    let base = format!("{}/pipelines", repo.api_path());
    match cmd {
        PipelineCmd::List { git_ref, json } => {
            let query: Vec<(&str, &str)> = git_ref.as_deref().map(|r| ("ref", r)).into_iter().collect();
            let list = client.get(&base, &query)?;
            if json.json {
                print_json(&list);
                return Ok(());
            }
            let items = list.as_array().cloned().unwrap_or_default();
            if items.is_empty() {
                println!("No pipelines in {repo}. Push a commit with a .plaingit-ci.yml file to start one.");
                return Ok(());
            }
            let rows: Vec<Vec<String>> = items
                .iter()
                .map(|p| {
                    vec![
                        n(p, "id"),
                        s(p, "state").into(),
                        short_ref(s(p, "ref")).into(),
                        short_sha(s(p, "sha")),
                        ago(p["createdAt"].as_i64()),
                        duration(p),
                    ]
                })
                .collect();
            print_table(&["ID", "STATE", "REF", "COMMIT", "CREATED", "DURATION"], &rows);
        }
        PipelineCmd::View { id, json } => {
            let p = client.get(&format!("{base}/{id}"), &[])?;
            if json.json {
                print_json(&p);
                return Ok(());
            }
            print_pipeline(&p);
        }
        PipelineCmd::Run { git_ref } => {
            let git_ref = match git_ref.or_else(git::current_branch) {
                Some(r) => r,
                None => s(&client.get(&repo.api_path(), &[])?, "defaultBranch").to_string(),
            };
            let p = client.post(&base, &json!({ "ref": git_ref }))?;
            println!("Started pipeline {} for {git_ref} in {repo}.", n(&p, "id"));
            if !s(&p, "webUrl").is_empty() {
                println!("  {}", s(&p, "webUrl"));
            }
        }
        PipelineCmd::Cancel { id } => {
            client.post(&format!("{base}/{id}/cancel"), &json!({}))?;
            println!("Canceled the unfinished jobs of pipeline {id}.");
        }
        PipelineCmd::Retry { id } => {
            let p = client.post(&format!("{base}/{id}/retry"), &json!({}))?;
            match p["id"].as_i64() {
                Some(new_id) => println!("Started pipeline {new_id} for the same commit as pipeline {id}."),
                None => println!("Started a new pipeline for the same commit as pipeline {id}."),
            }
        }
    }
    Ok(())
}

fn print_pipeline(p: &Value) {
    println!("Pipeline {} on {} ({})", n(p, "id"), short_ref(s(p, "ref")), short_sha(s(p, "sha")));
    println!("State:    {}", s(p, "state"));
    println!("Created:  {}", ago(p["createdAt"].as_i64()));
    let d = duration(p);
    if !d.is_empty() {
        println!("Duration: {d}");
    }
    println!("URL:      {}", s(p, "webUrl"));
    let jobs = p["jobs"].as_array().cloned().unwrap_or_default();
    if jobs.is_empty() {
        return;
    }
    println!();
    let rows: Vec<Vec<String>> = jobs
        .iter()
        .map(|j| vec![n(j, "id"), s(j, "stage").into(), s(j, "name").into(), s(j, "state").into(), duration(j)])
        .collect();
    print_table(&["JOB", "STAGE", "NAME", "STATE", "DURATION"], &rows);
    println!("\nRead a log with pgit job log <job>.");
}

fn is_finished(state: &str) -> bool {
    matches!(state, "success" | "failed" | "canceled" | "skipped")
}

pub fn run_job(repo_flag: Option<&str>, cmd: JobCmd) -> Result<()> {
    let repo = git::resolve_repo(repo_flag)?;
    let client = Client::from_config()?;
    let JobCmd::Log { id, follow } = cmd;
    let path = format!("{}/jobs/{id}/log", repo.api_path());
    let mut offset: usize = 0;
    let mut out = std::io::stdout();
    loop {
        let off = offset.to_string();
        let (bytes, state) = client.get_bytes(&path, &[("offset", &off)], "X-Job-State")?;
        out.write_all(&bytes)?;
        out.flush()?;
        offset += bytes.len();
        let state = state.unwrap_or_default();
        if !follow {
            return Ok(());
        }
        // Stop only on an empty read, so output written just before the end is not lost.
        if bytes.is_empty() && (state.is_empty() || is_finished(&state)) {
            if !state.is_empty() {
                eprintln!("\nJob {id} ended: {state}.");
            }
            return Ok(());
        }
        if bytes.is_empty() {
            std::thread::sleep(Duration::from_secs(2));
        }
    }
}
