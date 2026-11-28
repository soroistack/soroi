use crate::internal_api::{InternalApi, Repo, User};
use crate::refs::{self, Snapshot};

/// Runs after git receive-pack ends. It fixes HEAD after a first push without "main", then reports the
/// changed refs to the web app. The client waits for this, so the next request already sees the new state.
/// A linked repo always reports, even without changes, so the web app frees the lock of this push.
pub async fn after_push(api: &InternalApi, repo: &Repo, user: Option<&User>, before: &Snapshot, push_id: Option<&str>) {
    let after = refs::snapshot(&repo.dir).await;
    let changes = refs::diff(before, &after);
    if changes.is_empty() && push_id.is_none() {
        return;
    }
    if !changes.is_empty() {
        refs::fix_head(&repo.dir).await;
    }
    if let Err(err) = api.pushed(repo.id, user.map(|u| u.id.as_str()), push_id, &changes).await {
        eprintln!("gitd: report push of repo {}: {err:#}", repo.id);
    }
}
