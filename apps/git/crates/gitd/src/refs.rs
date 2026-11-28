use std::collections::BTreeMap;
use std::path::Path;

use serde::Serialize;

use crate::gitcmd;

/// Marks a ref that did not exist before or after a push, like git's own hooks do.
pub const ZERO_SHA: &str = "0000000000000000000000000000000000000000";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RefChange {
    #[serde(rename = "ref")]
    pub name: String,
    pub before: String,
    pub after: String,
}

pub type Snapshot = BTreeMap<String, String>;

/// Maps every branch and tag to its object. A failed read gives an empty map.
pub async fn snapshot(dir: &Path) -> Snapshot {
    let Ok(out) =
        gitcmd::output(dir, &["for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/", "refs/tags/"]).await
    else {
        return Snapshot::new();
    };
    out.lines().filter_map(|line| line.split_once(' ')).map(|(name, sha)| (name.to_string(), sha.to_string())).collect()
}

pub fn diff(before: &Snapshot, after: &Snapshot) -> Vec<RefChange> {
    let mut changes = Vec::new();
    for (name, sha) in after {
        match before.get(name) {
            None => changes.push(RefChange { name: name.clone(), before: ZERO_SHA.into(), after: sha.clone() }),
            Some(old) if old != sha => {
                changes.push(RefChange { name: name.clone(), before: old.clone(), after: sha.clone() })
            }
            Some(_) => {}
        }
    }
    for (name, sha) in before {
        if !after.contains_key(name) {
            changes.push(RefChange { name: name.clone(), before: sha.clone(), after: ZERO_SHA.into() });
        }
    }
    changes.sort_by(|a, b| a.name.cmp(&b.name));
    changes
}

/// Points HEAD at an existing branch when it names a missing one, as after a first push without "main".
/// It prefers main, then master, then the first branch.
pub async fn fix_head(dir: &Path) {
    let Ok(head) = gitcmd::output(dir, &["symbolic-ref", "HEAD"]).await else { return };
    let head = head.trim().to_string();
    if gitcmd::output(dir, &["rev-parse", "--verify", "--quiet", &head]).await.is_ok() {
        return;
    }
    let Ok(out) = gitcmd::output(dir, &["for-each-ref", "--format=%(refname)", "refs/heads/"]).await else { return };
    let branches: Vec<&str> = out.split_whitespace().collect();
    let Some(first) = branches.first() else { return };
    let pick =
        ["refs/heads/main", "refs/heads/master"].into_iter().find(|want| branches.contains(want)).unwrap_or(first);
    let _ = gitcmd::output(dir, &["symbolic-ref", "HEAD", pick]).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    fn snap(pairs: &[(&str, &str)]) -> Snapshot {
        pairs.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect()
    }

    #[test]
    fn diff_lists_created_updated_and_deleted_refs() {
        let before = snap(&[("refs/heads/main", "a"), ("refs/heads/old", "b"), ("refs/tags/v1", "c")]);
        let after = snap(&[("refs/heads/main", "d"), ("refs/heads/new", "e"), ("refs/tags/v1", "c")]);
        let changes = diff(&before, &after);
        assert_eq!(
            changes,
            vec![
                RefChange { name: "refs/heads/main".into(), before: "a".into(), after: "d".into() },
                RefChange { name: "refs/heads/new".into(), before: ZERO_SHA.into(), after: "e".into() },
                RefChange { name: "refs/heads/old".into(), before: "b".into(), after: ZERO_SHA.into() },
            ]
        );
        assert!(diff(&before, &before).is_empty());
    }
}
