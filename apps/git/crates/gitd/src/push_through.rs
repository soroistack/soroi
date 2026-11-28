//! Push through for linked repos. Their code lives in an original on GitHub or GitLab, so a push must land
//! there before PlainGit takes it. receive-pack of a linked repo runs a pre-receive hook: it gets the pushed
//! objects in quarantine and the ref updates, before any ref moves. The hook is this binary (`plaingit hook
//! pre-receive`). It hands the updates and the quarantine folders to the web app, which pushes them to the
//! original with the token, all refs at once. A refusal there makes the hook fail, so receive-pack drops the
//! objects and updates no ref, and the original's message reaches the client as `remote:` lines.
//!
//! The hook file has no paths and no secrets. gitd passes everything in the environment of receive-pack,
//! which the hook inherits: the binary, the web app's address and secret, the repo, the pusher and an id
//! for this push. The token never leaves the web app.

use std::io::{Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tokio::process::Command;

use crate::internal_api::{InternalApi, Repo, User, http_client};
use crate::refs::RefChange;

const HOOK: &str = "#!/bin/sh\n# PlainGit: forwards a push of a linked repository to its original first.\nexec \"$PLAINGIT_HOOK_BIN\" hook pre-receive\n";

pub struct Setup {
    /// The folder with the pre-receive hook. Only receive-pack of a linked repo points core.hooksPath here.
    pub hooks_dir: PathBuf,
    /// This binary, which the hook runs.
    pub bin: PathBuf,
}

/// Writes `<data>/hooks/pre-receive` through a temp file and a rename, so a push never runs half a file.
pub fn install(data_dir: &Path) -> anyhow::Result<Setup> {
    let hooks_dir = data_dir.join("hooks");
    std::fs::create_dir_all(&hooks_dir)?;
    let path = hooks_dir.join("pre-receive");
    if std::fs::read_to_string(&path).ok().as_deref() != Some(HOOK) {
        let tmp = hooks_dir.join(format!(".pre-receive.{}.tmp", std::process::id()));
        let mut file = std::fs::File::create(&tmp)?;
        file.write_all(HOOK.as_bytes())?;
        file.set_permissions(std::fs::Permissions::from_mode(0o755))?;
        std::fs::rename(&tmp, &path)?;
    }
    Ok(Setup { hooks_dir, bin: std::env::current_exe()? })
}

/// The git arguments of receive-pack. A linked repo gets the hook folder.
pub fn receive_pack_args(api: &InternalApi, repo: &Repo, rest: &[&str]) -> Vec<String> {
    let mut args = Vec::new();
    if let Some(setup) = api.push_through.as_ref().filter(|_| repo.linked) {
        args.push("-c".to_string());
        args.push(format!("core.hooksPath={}", setup.hooks_dir.display()));
    }
    args.push("receive-pack".to_string());
    args.extend(rest.iter().map(|s| s.to_string()));
    args
}

/// Gives the hook what it needs to reach the web app. It returns this push's id, or None for a repo that
/// is not linked.
pub fn configure(cmd: &mut Command, api: &InternalApi, repo: &Repo, user: Option<&User>) -> Option<String> {
    let setup: &Arc<Setup> = api.push_through.as_ref().filter(|_| repo.linked)?;
    let bytes: [u8; 16] = rand::random();
    let push_id: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    cmd.env("PLAINGIT_HOOK_BIN", &setup.bin);
    cmd.env("PLAINGIT_HOOK_API", &*api.base);
    cmd.env("PLAINGIT_HOOK_SECRET", &*api.secret);
    cmd.env("PLAINGIT_HOOK_REPO", repo.id.to_string());
    cmd.env("PLAINGIT_HOOK_PUSH", &push_id);
    if let Some(u) = user {
        cmd.env("PLAINGIT_HOOK_USER", &u.id);
    }
    Some(push_id)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForwardRequest {
    pub repo_id: i64,
    pub user_id: Option<String>,
    pub push_id: String,
    pub updates: Vec<RefChange>,
    pub object_directory: String,
    pub alternate_object_directories: String,
}

#[derive(Deserialize, Debug)]
pub struct ForwardAnswer {
    pub ok: bool,
    #[serde(default)]
    pub message: String,
}

/// Reads pre-receive's stdin: one "<old> <new> <ref>" line per updated ref.
pub fn parse_updates(input: &str) -> Vec<RefChange> {
    input
        .lines()
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            let (before, after, name) = (parts.next()?, parts.next()?, parts.next()?);
            Some(RefChange { name: name.to_string(), before: before.to_string(), after: after.to_string() })
        })
        .collect()
}

/// git may name the quarantine relative to the repo folder, the hook's working folder. The web app runs in
/// another folder, so every path goes out absolute. An empty list means the repo's own objects.
pub fn absolute_dirs(cwd: &Path, list: &str) -> String {
    list.split(':').filter(|p| !p.is_empty()).map(|p| cwd.join(p).display().to_string()).collect::<Vec<_>>().join(":")
}

/// `plaingit hook pre-receive`: asks the web app to forward the push, prints its message, and fails the hook
/// when the original refused.
pub async fn run_hook() -> anyhow::Result<i32> {
    let var = |k: &str| std::env::var(k).unwrap_or_default();
    let repo_id: i64 = match var("PLAINGIT_HOOK_REPO").parse() {
        Ok(id) => id,
        Err(_) => {
            eprintln!("PlainGit: this hook only runs inside a push to PlainGit.");
            return Ok(1);
        }
    };
    let api = InternalApi {
        client: http_client(),
        base: var("PLAINGIT_HOOK_API").into(),
        secret: var("PLAINGIT_HOOK_SECRET").into(),
        push_through: None,
    };
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input)?;
    let cwd = std::env::current_dir()?;
    let mut objects = absolute_dirs(&cwd, &var("GIT_OBJECT_DIRECTORY"));
    if objects.is_empty() {
        objects = cwd.join("objects").display().to_string();
    }
    let user = var("PLAINGIT_HOOK_USER");
    let req = ForwardRequest {
        repo_id,
        user_id: (!user.is_empty()).then_some(user),
        push_id: var("PLAINGIT_HOOK_PUSH"),
        updates: parse_updates(&input),
        object_directory: objects,
        alternate_object_directories: absolute_dirs(&cwd, &var("GIT_ALTERNATE_OBJECT_DIRECTORIES")),
    };
    match api.forward(&req).await {
        Ok(answer) => {
            if !answer.message.is_empty() {
                eprintln!("{}", answer.message);
            }
            Ok(if answer.ok { 0 } else { 1 })
        }
        Err(err) => {
            eprintln!("PlainGit could not forward the push to the original repository: {err:#}");
            Ok(1)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_ref_updates() {
        let updates = parse_updates("aaa bbb refs/heads/main\n000 ccc refs/tags/v1\n\nbroken\n");
        assert_eq!(
            updates,
            vec![
                RefChange { name: "refs/heads/main".into(), before: "aaa".into(), after: "bbb".into() },
                RefChange { name: "refs/tags/v1".into(), before: "000".into(), after: "ccc".into() },
            ]
        );
    }

    #[test]
    fn makes_quarantine_paths_absolute() {
        let cwd = Path::new("/data/repos/3.git");
        assert_eq!(
            absolute_dirs(cwd, "./objects/tmp_objdir-incoming-x"),
            "/data/repos/3.git/./objects/tmp_objdir-incoming-x"
        );
        assert_eq!(absolute_dirs(cwd, "/abs/objects:rel"), "/abs/objects:/data/repos/3.git/rel");
        assert_eq!(absolute_dirs(cwd, ""), "");
    }

    #[test]
    fn installs_a_hook_without_secrets() {
        let dir = tempfile::tempdir().unwrap();
        let setup = install(dir.path()).unwrap();
        let hook = std::fs::read_to_string(setup.hooks_dir.join("pre-receive")).unwrap();
        assert!(hook.contains("$PLAINGIT_HOOK_BIN"));
        assert!(!hook.contains(&dir.path().display().to_string()));
        install(dir.path()).unwrap();
    }
}
