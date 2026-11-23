use anyhow::Result;
use serde_json::json;

use super::WorkspaceCmd;
use super::output::{print_json, print_table, s};
use crate::api::Client;

pub fn run(cmd: WorkspaceCmd) -> Result<()> {
    let client = Client::from_config()?;
    match cmd {
        WorkspaceCmd::List { json } => {
            let list = client.get("/workspaces", &[])?;
            if json.json {
                print_json(&list);
                return Ok(());
            }
            let rows: Vec<Vec<String>> = list
                .as_array()
                .cloned()
                .unwrap_or_default()
                .iter()
                .map(|w| {
                    let personal = w.get("personal").and_then(|p| p.as_bool()).unwrap_or(false);
                    let role = if personal { "personal".to_string() } else { s(w, "role").to_string() };
                    vec![s(w, "slug").into(), s(w, "name").into(), role]
                })
                .collect();
            print_table(&["SLUG", "NAME", "ROLE"], &rows);
        }
        WorkspaceCmd::Create { slug, name } => {
            let name = name.unwrap_or_else(|| slug.clone());
            client.post("/workspaces", &json!({ "slug": slug, "name": name }))?;
            println!("Created workspace {slug}. Create a repo in it with pgit repo create <name> --workspace {slug}.");
        }
    }
    Ok(())
}
