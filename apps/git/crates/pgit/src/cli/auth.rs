use std::io::{BufRead, IsTerminal, Write};

use anyhow::{Context, Result, bail};

use crate::api::Client;
use crate::config::{self, UserConfig};

pub fn login(url: &str, token: Option<String>) -> Result<()> {
    let url = config::normalize_url(url)?;
    let token = match token {
        Some(t) => t,
        None => read_token()?,
    };
    let token = token.trim().to_string();
    if !token.starts_with("pgt_") {
        bail!("An access token starts with pgt_. Create one in Settings, Access tokens.");
    }
    let user = Client::new(&url, &token).get("/user", &[])?;
    let path = config::user_config_path()?;
    config::save_toml(&path, &UserConfig { url: url.clone(), token })?;
    println!("Logged in to {url} as {}.", user["username"].as_str().unwrap_or("?"));
    println!("Saved to {}.", path.display());
    Ok(())
}

/// Reads the token from stdin, so it does not end up in the shell history.
fn read_token() -> Result<String> {
    let stdin = std::io::stdin();
    if stdin.is_terminal() {
        eprint!("Paste your access token (pgt_...): ");
        std::io::stderr().flush()?;
    }
    let mut line = String::new();
    stdin.lock().read_line(&mut line).context("could not read the token from stdin")?;
    Ok(line)
}

pub fn logout() -> Result<()> {
    let path = config::user_config_path()?;
    match std::fs::remove_file(&path) {
        Ok(()) => println!("Logged out. Removed {}.", path.display()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => println!("You were not logged in."),
        Err(e) => return Err(e).with_context(|| format!("could not remove {}", path.display())),
    }
    Ok(())
}
