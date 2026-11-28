use std::process::Command;

use anyhow::{Result, anyhow, bail};

/// A repository as `namespace/name`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RepoRef {
    pub namespace: String,
    pub name: String,
}

impl RepoRef {
    pub fn parse(s: &str) -> Result<RepoRef> {
        let s = s.trim().trim_matches('/');
        let s = s.strip_suffix(".git").unwrap_or(s);
        match s.split_once('/') {
            Some((ns, name)) if valid_part(ns) && valid_part(name) => {
                Ok(RepoRef { namespace: ns.to_string(), name: name.to_string() })
            }
            _ => bail!("{s:?} is not a repository name. Use the form owner/name."),
        }
    }

    pub fn api_path(&self) -> String {
        format!("/repos/{}/{}", self.namespace, self.name)
    }
}

impl std::fmt::Display for RepoRef {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}/{}", self.namespace, self.name)
    }
}

fn valid_part(s: &str) -> bool {
    !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
}

/// Gets `owner/name` from a remote URL. Takes the last two path parts, so a server
/// under a sub-path also works. Handles `https://`, `ssh://` and `git@host:owner/name`.
pub fn parse_remote_url(url: &str) -> Option<RepoRef> {
    let url = url.trim();
    let path = if let Some((_, rest)) = url.split_once("://") {
        // Drop the host part (and any user or port).
        rest.split_once('/')?.1
    } else if let Some((host, path)) = url.split_once(':') {
        // scp-like syntax: [user@]host:path. A path with a slash before the colon is a local path.
        if host.contains('/') {
            return None;
        }
        path
    } else {
        return None;
    };
    let path = path.trim_end_matches('/');
    let path = path.strip_suffix(".git").unwrap_or(path);
    let mut parts = path.rsplit('/').filter(|p| !p.is_empty());
    let name = parts.next()?;
    let namespace = parts.next()?;
    RepoRef::parse(&format!("{namespace}/{name}")).ok()
}

fn git_output(args: &[&str]) -> Option<String> {
    let out = Command::new("git").args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// The repo from `-R`, or else from the `origin` remote of the current folder.
pub fn resolve_repo(flag: Option<&str>) -> Result<RepoRef> {
    if let Some(r) = flag {
        return RepoRef::parse(r);
    }
    let url = git_output(&["remote", "get-url", "origin"]).ok_or_else(|| {
        anyhow!("Could not find the repository. Run this inside a clone with an origin remote, or pass -R owner/name.")
    })?;
    parse_remote_url(&url)
        .ok_or_else(|| anyhow!("Could not read owner/name from the origin URL {url:?}. Pass -R owner/name."))
}

pub fn current_branch() -> Option<String> {
    git_output(&["symbolic-ref", "--quiet", "--short", "HEAD"]).filter(|b| !b.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn r(ns: &str, name: &str) -> Option<RepoRef> {
        Some(RepoRef { namespace: ns.into(), name: name.into() })
    }

    #[test]
    fn parses_https_urls() {
        assert_eq!(parse_remote_url("https://git.example.com/kaarel/shop.git"), r("kaarel", "shop"));
        assert_eq!(parse_remote_url("https://git.example.com/kaarel/shop"), r("kaarel", "shop"));
        assert_eq!(parse_remote_url("https://git.example.com/kaarel/shop/"), r("kaarel", "shop"));
        assert_eq!(parse_remote_url("http://user:pw@git.example.com:8080/sunly/api.git"), r("sunly", "api"));
        assert_eq!(parse_remote_url("https://example.com/git/kaarel/shop.git"), r("kaarel", "shop"));
    }

    #[test]
    fn parses_ssh_urls() {
        assert_eq!(parse_remote_url("ssh://git@git.example.com:2222/kaarel/shop.git"), r("kaarel", "shop"));
        assert_eq!(parse_remote_url("git@git.example.com:kaarel/shop.git"), r("kaarel", "shop"));
        assert_eq!(parse_remote_url("git.example.com:sunly/my-app.v2"), r("sunly", "my-app.v2"));
    }

    #[test]
    fn rejects_bad_urls() {
        assert_eq!(parse_remote_url("https://git.example.com/shop.git"), None);
        assert_eq!(parse_remote_url("/home/kaarel/shop"), None);
        assert_eq!(parse_remote_url("./a:b/c"), None);
        assert_eq!(parse_remote_url(""), None);
    }

    #[test]
    fn parses_repo_flag() {
        assert_eq!(RepoRef::parse("kaarel/shop").ok(), r("kaarel", "shop"));
        assert_eq!(RepoRef::parse("kaarel/shop.git").ok(), r("kaarel", "shop"));
        assert!(RepoRef::parse("shop").is_err());
        assert!(RepoRef::parse("a/b/c").is_err());
        assert!(RepoRef::parse("a/b c").is_err());
    }
}
