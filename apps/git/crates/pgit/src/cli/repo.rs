use std::process::Command;

use anyhow::{Context, Result, bail};
use serde_json::json;

use super::RepoCmd;
use super::output::{print_json, print_table, s, truncate};
use crate::api::Client;
use crate::git::RepoRef;

pub fn run(cmd: RepoCmd) -> Result<()> {
    let client = Client::from_config()?;
    match cmd {
        RepoCmd::List { json } => {
            let repos = client.get("/repos", &[])?;
            if json.json {
                print_json(&repos);
                return Ok(());
            }
            let list = repos.as_array().cloned().unwrap_or_default();
            if list.is_empty() {
                println!("No repositories. Create one with pgit repo create <name>.");
                return Ok(());
            }
            let rows: Vec<Vec<String>> = list
                .iter()
                .map(|r| {
                    let vis = if r["isPrivate"].as_bool().unwrap_or(true) { "private" } else { "public" };
                    vec![s(r, "fullName").into(), vis.into(), truncate(s(r, "description"), 60)]
                })
                .collect();
            print_table(&["NAME", "VISIBILITY", "DESCRIPTION"], &rows);
        }
        RepoCmd::Create { name, workspace, public, description } => {
            let mut body = json!({ "name": name, "description": description, "isPrivate": !public });
            if let Some(g) = workspace {
                body["namespace"] = json!(g);
            }
            let repo = client.post("/repos", &body)?;
            println!("Created {}.", s(&repo, "fullName"));
            println!("  {}", s(&repo, "webUrl"));
            println!("Push an existing clone with:");
            println!("  git remote add origin {}", clone_url(&repo, false));
            println!("  git push -u origin HEAD");
        }
        RepoCmd::Clone { repo, dir, https } => {
            let r = RepoRef::parse(&repo)?;
            let info = client.get(&r.api_path(), &[])?;
            let url = clone_url(&info, https);
            if url.is_empty() {
                bail!("The server did not send a clone URL for {r}.");
            }
            let mut git = Command::new("git");
            git.arg("clone").arg(url);
            if let Some(d) = dir {
                git.arg(d);
            }
            let status = git.status().context("could not run git. Is it installed?")?;
            if !status.success() {
                std::process::exit(status.code().unwrap_or(1));
            }
        }
    }
    Ok(())
}

// clone_url prefers SSH. A server with SSH turned off sends no SSH URL, so HTTPS is used then.
fn clone_url(repo: &serde_json::Value, https: bool) -> &str {
    let ssh = s(repo, "cloneSsh");
    if https || ssh.is_empty() {
        s(repo, "cloneHttp")
    } else {
        ssh
    }
}
