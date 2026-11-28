use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};

pub fn unit_text(exe: &Path, config: &Path) -> String {
    format!(
        "[Unit]
Description=PlainGit CI runner
Wants=network-online.target
After=network-online.target docker.service

[Service]
ExecStart={exe} runner run --config {config}
Restart=always
RestartSec=5
# A deleted runner exits with {unregistered}. Restarting would not help.
RestartPreventExitStatus={unregistered}
# Only pgit gets SIGTERM. It stops the running jobs and reports them before it exits.
KillMode=mixed
TimeoutStopSec=60

[Install]
WantedBy=multi-user.target
",
        exe = exe.display(),
        config = config.display(),
        unregistered = super::EXIT_UNREGISTERED
    )
}

fn absolute(path: &Path) -> Result<PathBuf> {
    Ok(if path.is_absolute() { path.to_path_buf() } else { std::env::current_dir()?.join(path) })
}

pub fn install(config: &Path, output: &Path) -> Result<()> {
    let config = absolute(config)?;
    if !config.exists() {
        bail!(
            "No runner config at {}. Run pgit runner register --url <server> --token <pgrt_...> first.",
            config.display()
        );
    }
    let exe = std::env::current_exe().context("could not find the path of the pgit binary")?;
    let exe = exe.canonicalize().unwrap_or(exe);
    std::fs::write(output, unit_text(&exe, &config)).map_err(|e| {
        if e.kind() == std::io::ErrorKind::PermissionDenied {
            anyhow::anyhow!(
                "Could not write {}: permission denied. Run this as root: sudo pgit runner install-service",
                output.display()
            )
        } else {
            anyhow::anyhow!("Could not write {}: {e}", output.display())
        }
    })?;
    let unit = output.file_stem().and_then(|s| s.to_str()).unwrap_or("pgit-runner");
    println!("Wrote {}.", output.display());
    println!("Start the runner now and at every boot with:");
    println!("  systemctl daemon-reload && systemctl enable --now {unit}");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unit_runs_pgit_with_config() {
        let text = unit_text(Path::new("/usr/local/bin/pgit"), Path::new("/etc/pgit/runner.toml"));
        assert!(text.contains("ExecStart=/usr/local/bin/pgit runner run --config /etc/pgit/runner.toml\n"));
        assert!(text.contains("WantedBy=multi-user.target"));
    }
}
