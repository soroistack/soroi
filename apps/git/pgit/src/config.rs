use std::fs;
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, anyhow, bail};
use serde::{Deserialize, Serialize};

/// Login data for the user CLI, saved in `~/.config/pgit/config.toml`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UserConfig {
    pub url: String,
    pub token: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, clap::ValueEnum)]
#[serde(rename_all = "lowercase")]
pub enum Executor {
    Docker,
    Shell,
}

impl Executor {
    pub fn as_str(self) -> &'static str {
        match self {
            Executor::Docker => "docker",
            Executor::Shell => "shell",
        }
    }
}

/// Runner settings, saved by `pgit runner register`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RunnerConfig {
    pub url: String,
    pub token: String,
    pub id: i64,
    pub name: String,
    pub executor: Executor,
    #[serde(default)]
    pub labels: Vec<String>,
    #[serde(default = "default_concurrency")]
    pub concurrency: usize,
    /// Parent folder for job work folders.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub work_dir: Option<PathBuf>,
}

fn default_concurrency() -> usize {
    1
}

pub fn is_root() -> bool {
    // SAFETY: geteuid has no preconditions and cannot fail.
    unsafe { libc::geteuid() == 0 }
}

fn home_dir() -> Result<PathBuf> {
    std::env::var_os("HOME")
        .filter(|h| !h.is_empty())
        .map(PathBuf::from)
        .ok_or_else(|| anyhow!("HOME is not set, so pgit cannot find its config folder"))
}

pub fn config_dir() -> Result<PathBuf> {
    if let Some(xdg) = std::env::var_os("XDG_CONFIG_HOME").filter(|x| !x.is_empty()) {
        return Ok(PathBuf::from(xdg).join("pgit"));
    }
    Ok(home_dir()?.join(".config").join("pgit"))
}

pub fn user_config_path() -> Result<PathBuf> {
    Ok(config_dir()?.join("config.toml"))
}

/// Root runners (cloud-init, systemd) keep their config in /etc.
pub fn default_runner_config_path() -> Result<PathBuf> {
    if is_root() {
        return Ok(PathBuf::from("/etc/pgit/runner.toml"));
    }
    Ok(config_dir()?.join("runner.toml"))
}

pub fn default_work_dir() -> Result<PathBuf> {
    if is_root() {
        return Ok(PathBuf::from("/var/lib/pgit-runner/builds"));
    }
    if let Some(xdg) = std::env::var_os("XDG_CACHE_HOME").filter(|x| !x.is_empty()) {
        return Ok(PathBuf::from(xdg).join("pgit").join("builds"));
    }
    Ok(home_dir()?.join(".cache").join("pgit").join("builds"))
}

/// Writes a file that only the owner can read, because it holds a token.
pub fn write_private(path: &Path, contents: &str) -> Result<()> {
    if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(dir)
            .with_context(|| format!("could not create {}", dir.display()))?;
    }
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)
        .with_context(|| format!("could not write {}", path.display()))?;
    // `mode` only applies to new files. An old file can have wider rights.
    file.set_permissions(fs::Permissions::from_mode(0o600))?;
    file.write_all(contents.as_bytes())?;
    Ok(())
}

pub fn save_toml<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    write_private(path, &toml::to_string(value)?)
}

pub fn load_toml<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<Option<T>> {
    let text = match fs::read_to_string(path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e).with_context(|| format!("could not read {}", path.display())),
    };
    let value = toml::from_str(&text).with_context(|| format!("{} is not valid", path.display()))?;
    Ok(Some(value))
}

pub fn load_user_config() -> Result<UserConfig> {
    let path = user_config_path()?;
    match load_toml(&path)? {
        Some(c) => Ok(c),
        None => bail!("You are not logged in. Run pgit login --url <server> --token <pgt_...> first."),
    }
}

pub fn load_runner_config(path: &Path) -> Result<RunnerConfig> {
    match load_toml(path)? {
        Some(c) => Ok(c),
        None => bail!(
            "No runner config at {}. Run pgit runner register --url <server> --token <pgrt_...> first.",
            path.display()
        ),
    }
}

/// Removes a trailing slash so paths can be appended with `format!`.
pub fn normalize_url(url: &str) -> Result<String> {
    let url = url.trim().trim_end_matches('/');
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        bail!("The server URL must start with https:// (got {url:?})");
    }
    Ok(url.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pgit-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn user_config_round_trip_is_private() {
        let dir = temp_dir("cfg");
        let path = dir.join("sub").join("config.toml");
        let cfg = UserConfig { url: "https://git.example.com".into(), token: "pgt_abc".into() };
        save_toml(&path, &cfg).unwrap();
        let mode = fs::metadata(&path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
        let loaded: UserConfig = load_toml(&path).unwrap().unwrap();
        assert_eq!(loaded, cfg);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn rewrite_tightens_old_permissions() {
        let dir = temp_dir("perm");
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("runner.toml");
        fs::write(&path, "old").unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o644)).unwrap();
        write_private(&path, "new").unwrap();
        assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn runner_config_defaults() {
        let text = r#"
            url = "https://git.example.com"
            token = "pgr_x"
            id = 3
            name = "build-1"
            executor = "shell"
        "#;
        let cfg: RunnerConfig = toml::from_str(text).unwrap();
        assert_eq!(cfg.executor, Executor::Shell);
        assert_eq!(cfg.concurrency, 1);
        assert!(cfg.labels.is_empty());
        assert!(cfg.work_dir.is_none());
    }

    #[test]
    fn missing_file_is_none() {
        let path = temp_dir("missing").join("nope.toml");
        assert!(load_toml::<UserConfig>(&path).unwrap().is_none());
    }

    #[test]
    fn normalize_url_strips_slash_and_checks_scheme() {
        assert_eq!(normalize_url("https://git.example.com/").unwrap(), "https://git.example.com");
        assert!(normalize_url("git.example.com").is_err());
    }
}
