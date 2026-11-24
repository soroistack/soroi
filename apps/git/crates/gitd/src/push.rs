use crate::internal_api::{InternalApi, Repo, User};
use crate::refs::{self, Snapshot};

/// Runs after git receive-pack ends. It fixes HEAD after a first push without "main", then reports the
/// changed refs to the web app. The client waits for this, so the next request already sees the new state.
pub async fn after_push(api: &InternalApi, repo: &Repo, user: Option<&User>, before: &Snapshot) {
    let after = refs::snapshot(&repo.dir).await;
    let changes = refs::diff(before, &after);
    if changes.is_empty() {
        return;
    }
    refs::fix_head(&repo.dir).await;
    if let Err(err) = api.pushed(repo.id, user.map(|u| u.id.as_str()), &changes).await {
        eprintln!("gitd: report push of repo {}: {err:#}", repo.id);
    }
}
