use std::path::Path;

use anyhow::{Result, bail};

use super::api::Job;

pub const DEFAULT_IMAGE: &str = "alpine:3.22";

/// Quotes a string for POSIX sh.
pub fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', r"'\''"))
}

/// Builds the job script for `sh -ec`. Each line is echoed as `$ <line>` before it runs.
pub fn build_script(lines: &[String]) -> String {
    let mut out = String::new();
    for line in lines {
        out.push_str(&format!("printf '%s\\n' {}\n", sh_quote(&format!("$ {line}"))));
        out.push_str(line);
        out.push('\n');
    }
    out
}

/// Inserts `ci-job:<token>@` into an http(s) clone URL, replacing any user in it.
pub fn authed_clone_url(clone_url: &str, token: &str) -> Result<String> {
    let Some((scheme, rest)) = clone_url.split_once("://") else {
        bail!("the clone URL {clone_url:?} has no scheme");
    };
    if scheme != "https" && scheme != "http" {
        bail!("the clone URL {clone_url:?} is not http or https");
    }
    let (authority, path) = rest.split_once('/').unwrap_or((rest, ""));
    let host = authority.rsplit_once('@').map_or(authority, |(_, h)| h);
    Ok(format!("{scheme}://ci-job:{token}@{host}/{path}"))
}

/// Variable names that are safe to pass to sh and `docker run -e`.
pub fn valid_env_name(name: &str) -> bool {
    let mut chars = name.chars();
    matches!(chars.next(), Some(c) if c.is_ascii_alphabetic() || c == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub fn container_name(job_id: i64) -> String {
    format!("pgit-job-{job_id}-{}", std::process::id())
}

/// Arguments for `docker`. Variables are passed as `-e KEY` and their values come from
/// the docker client's environment, so they do not show in the process list.
pub fn docker_args(job: &Job, workdir: &Path, container: &str, script: &str) -> Vec<String> {
    let dest = format!("/builds/{}", job.repo.full_name);
    let image = if job.image.trim().is_empty() { DEFAULT_IMAGE } else { job.image.trim() };
    let mut args = vec![
        "run".to_string(),
        "--rm".into(),
        "--name".into(),
        container.into(),
        "-v".into(),
        format!("{}:{dest}", workdir.display()),
        "-w".into(),
        dest,
    ];
    for key in job.variables.keys().filter(|k| valid_env_name(k)) {
        args.push("-e".into());
        args.push(key.clone());
    }
    args.extend([image.to_string(), "sh".into(), "-ec".into(), script.to_string()]);
    args
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::runner::api::JobRepo;
    use std::collections::BTreeMap;
    use std::process::Command;

    fn job(image: &str) -> Job {
        Job {
            id: 12,
            token: "pgj_x".into(),
            pipeline_id: 5,
            name: "test".into(),
            stage: "test".into(),
            image: image.into(),
            script: vec!["npm ci".into()],
            variables: BTreeMap::from([("CI".into(), "true".into()), ("bad-name".into(), "x".into())]),
            repo: JobRepo {
                full_name: "kaarel/shop".into(),
                clone_url: "https://git.example.com/kaarel/shop.git".into(),
            },
            sha: "abc".into(),
            git_ref: "refs/heads/main".into(),
            timeout_seconds: 60,
        }
    }

    #[test]
    fn script_echoes_and_runs_each_line() {
        let script = build_script(&["echo 'hi'".into(), "false".into(), "echo never".into()]);
        let out = Command::new("sh").arg("-ec").arg(&script).output().unwrap();
        assert!(!out.status.success());
        assert_eq!(String::from_utf8_lossy(&out.stdout), "$ echo 'hi'\nhi\n$ false\n");
    }

    #[test]
    fn script_keeps_odd_characters() {
        let script = build_script(&[r#"printf '%s\n' "a b" $HOME"#.into()]);
        assert!(script.starts_with(r#"printf '%s\n' '$ printf '\''%s\n'\'' "a b" $HOME'"#));
        let out = Command::new("sh").arg("-ec").arg(&script).env("HOME", "/h").output().unwrap();
        assert_eq!(String::from_utf8_lossy(&out.stdout), "$ printf '%s\\n' \"a b\" $HOME\na b\n/h\n");
    }

    #[test]
    fn clone_url_gets_job_token() {
        let url = authed_clone_url("https://git.example.com/kaarel/shop.git", "pgj_t").unwrap();
        assert_eq!(url, "https://ci-job:pgj_t@git.example.com/kaarel/shop.git");
        let url = authed_clone_url("http://old@localhost:3000/a/b.git", "pgj_t").unwrap();
        assert_eq!(url, "http://ci-job:pgj_t@localhost:3000/a/b.git");
        assert!(authed_clone_url("git@host:a/b.git", "t").is_err());
    }

    #[test]
    fn docker_args_use_default_image_and_skip_bad_names() {
        let args = docker_args(&job(""), Path::new("/w/job-12"), "c1", "echo hi");
        assert_eq!(
            args,
            [
                "run",
                "--rm",
                "--name",
                "c1",
                "-v",
                "/w/job-12:/builds/kaarel/shop",
                "-w",
                "/builds/kaarel/shop",
                "-e",
                "CI",
                "alpine:3.22",
                "sh",
                "-ec",
                "echo hi"
            ]
        );
        let args = docker_args(&job("node:22"), Path::new("/w"), "c1", "x");
        assert!(args.contains(&"node:22".to_string()));
    }

    #[test]
    fn env_names() {
        assert!(valid_env_name("CI_COMMIT_SHA"));
        assert!(valid_env_name("_x1"));
        assert!(!valid_env_name("1X"));
        assert!(!valid_env_name("A=B"));
        assert!(!valid_env_name(""));
    }
}
