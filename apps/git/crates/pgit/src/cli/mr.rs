use anyhow::{Result, anyhow};
use serde_json::{Value, json};

use super::MrCmd;
use super::output::{ago, n, print_json, print_table, s, truncate};
use crate::api::Client;
use crate::git;

pub fn run(repo_flag: Option<&str>, cmd: MrCmd) -> Result<()> {
    let repo = git::resolve_repo(repo_flag)?;
    let client = Client::from_config()?;
    let base = format!("{}/merge_requests", repo.api_path());
    match cmd {
        MrCmd::List { state, json } => {
            let list = client.get(&base, &[("state", &state)])?;
            if json.json {
                print_json(&list);
                return Ok(());
            }
            let items = list.as_array().cloned().unwrap_or_default();
            if items.is_empty() {
                let which = if state == "all" { String::new() } else { format!("{state} ") };
                println!("No {which}merge requests in {repo}.");
                return Ok(());
            }
            let rows: Vec<Vec<String>> = items
                .iter()
                .map(|m| {
                    vec![
                        format!("#{}", n(m, "number")),
                        truncate(s(m, "title"), 50),
                        format!("{} -> {}", s(m, "sourceBranch"), s(m, "targetBranch")),
                        s(m, "author").into(),
                        status(m),
                        ago(m["updatedAt"].as_i64()),
                    ]
                })
                .collect();
            print_table(&["NUMBER", "TITLE", "BRANCHES", "AUTHOR", "STATUS", "UPDATED"], &rows);
        }
        MrCmd::Create { title, description, source, target } => {
            let source = match source {
                Some(s) => s,
                None => git::current_branch()
                    .ok_or_else(|| anyhow!("Could not find the current git branch. Pass --source <branch>."))?,
            };
            let mut body = json!({ "title": title, "description": description, "sourceBranch": source });
            if let Some(t) = target {
                body["targetBranch"] = json!(t);
            }
            let mr = client.post(&base, &body)?;
            println!("Created merge request #{} in {repo}.", n(&mr, "number"));
            println!("  {}", s(&mr, "webUrl"));
        }
        MrCmd::View { number, json } => {
            let mr = client.get(&format!("{base}/{number}"), &[])?;
            if json.json {
                print_json(&mr);
                return Ok(());
            }
            print_mr(&mr);
        }
        MrCmd::Merge { number, keep_branch } => {
            client.post(&format!("{base}/{number}/merge"), &json!({ "deleteSource": !keep_branch }))?;
            let note = if keep_branch { "" } else { " The source branch was deleted." };
            println!("Merged #{number} in {repo}.{note}");
        }
        MrCmd::Comment { number, body } => {
            client.post(&format!("{base}/{number}/comments"), &json!({ "body": body }))?;
            println!("Added a comment to #{number} in {repo}.");
        }
    }
    Ok(())
}

/// The state, with check and conflict status for open merge requests.
fn status(m: &Value) -> String {
    let mut out = s(m, "state").to_string();
    if out == "open" {
        if s(m, "mergeable") == "conflict" {
            out.push_str(", conflict");
        }
        match s(m, "checkState") {
            "" => {}
            c => out.push_str(&format!(", checks {c}")),
        }
    }
    out
}

fn print_mr(mr: &Value) {
    println!("#{} {}", n(mr, "number"), s(mr, "title"));
    println!("{} wants to merge {} into {}", s(mr, "author"), s(mr, "sourceBranch"), s(mr, "targetBranch"));
    println!("State:     {}", s(mr, "state"));
    if !s(mr, "checkState").is_empty() {
        println!("Checks:    {}", s(mr, "checkState"));
    }
    if !s(mr, "mergeable").is_empty() {
        println!("Mergeable: {}", s(mr, "mergeable"));
    }
    println!("Updated:   {}", ago(mr["updatedAt"].as_i64()));
    println!("URL:       {}", s(mr, "webUrl"));
    let desc = s(mr, "description").trim();
    if !desc.is_empty() {
        println!("\n{desc}");
    }
    let comments = mr["comments"].as_array().cloned().unwrap_or_default();
    if comments.is_empty() {
        return;
    }
    println!("\nComments ({}):", comments.len());
    for c in &comments {
        let place = match (s(c, "path"), c["line"].as_i64()) {
            ("", _) => String::new(),
            (p, Some(l)) if l > 0 => format!(" on {p}:{l}"),
            (p, _) => format!(" on {p}"),
        };
        println!("\n{}{place}, {}:", s(c, "author"), ago(c["createdAt"].as_i64()));
        for line in s(c, "body").lines() {
            println!("  {line}");
        }
    }
}
