package mergerequests

import (
	"context"
	"database/sql"
	"log/slog"
	"strings"
	"time"

	"plaingit/internal/repos"
)

// Event is a state change of an MR after a push, for the merge_request webhook.
type Event struct {
	MR     MR
	Action string // "updated" or "merged"
}

// SyncAfterPush keeps open MRs in step with their branches. A new commit on the source updates the MR.
// When the target gets the source's commits, for example by a merge on the command line, the MR becomes merged.
func SyncAfterPush(ctx context.Context, conn *sql.DB, repo *repos.Repo, changes []repos.RefChange) []Event {
	touched := map[string]bool{}
	for _, c := range changes {
		if b, ok := strings.CutPrefix(c.Ref, "refs/heads/"); ok {
			touched[b] = true
		}
	}
	if len(touched) == 0 {
		return nil
	}
	open, err := List(ctx, conn, repo.ID, "open")
	if err != nil {
		slog.Error("sync merge requests", "err", err)
		return nil
	}
	events := []Event{}
	now := time.Now().Unix()
	for _, m := range open {
		if !touched[m.SourceBranch] && !touched[m.TargetBranch] {
			continue
		}
		head := BranchSHA(ctx, repo.Dir, m.SourceBranch)
		target := BranchSHA(ctx, repo.Dir, m.TargetBranch)
		if head == "" || target == "" {
			continue
		}
		base := MergeBase(ctx, repo.Dir, target, head)
		if base == head {
			// The stored base_sha is from before the merge, so the MR still shows its diff.
			_, err := conn.ExecContext(ctx, "UPDATE merge_requests SET state = 'merged', head_sha = ?, closed_at = ?, updated_at = ? WHERE id = ?", head, now, now, m.ID)
			if err == nil {
				m.State, m.HeadSHA = "merged", head
				events = append(events, Event{m, "merged"})
			}
			continue
		}
		if head == m.HeadSHA && base == m.BaseSHA {
			continue
		}
		if _, err := conn.ExecContext(ctx, "UPDATE merge_requests SET head_sha = ?, base_sha = ?, updated_at = ? WHERE id = ?", head, base, now, m.ID); err != nil {
			continue
		}
		sourceMoved := head != m.HeadSHA
		m.HeadSHA, m.BaseSHA = head, base
		if sourceMoved {
			events = append(events, Event{m, "updated"})
		}
	}
	return events
}
