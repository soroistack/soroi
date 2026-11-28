use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use tokio::process::Command;

/// A git command in a bare repo with a clean environment, so the server user's git config never reaches repos.
pub fn command(repo_dir: &Path, args: &[&str]) -> Command {
    let mut cmd = Command::new("git");
    cmd.args(["-c", "core.quotepath=false", "-c", "safe.directory=*"]);
    cmd.args(args);
    cmd.current_dir(repo_dir);
    cmd.env_clear();
    cmd.env("PATH", std::env::var_os("PATH").unwrap_or_default());
    cmd.env("HOME", std::env::temp_dir());
    cmd.env("GIT_CONFIG_NOSYSTEM", "1");
    cmd.env("GIT_CONFIG_GLOBAL", "/dev/null");
    cmd.env("GIT_TERMINAL_PROMPT", "0");
    cmd.env("LANG", "C.UTF-8");
    // GIT_DIR is relative to the working folder, so "." works for relative and absolute data folders.
    cmd.env("GIT_DIR", ".");
    cmd.stdin(Stdio::null());
    cmd.kill_on_drop(true);
    cmd
}

/// Runs a short git read and returns stdout. It fails on a non-zero exit or after 10 seconds.
pub async fn output(repo_dir: &Path, args: &[&str]) -> anyhow::Result<String> {
    let mut cmd = command(repo_dir, args);
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    let out = tokio::time::timeout(Duration::from_secs(10), cmd.output()).await??;
    if !out.status.success() {
        anyhow::bail!("git {}: {}", args.first().unwrap_or(&""), String::from_utf8_lossy(&out.stderr).trim());
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}
