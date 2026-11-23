package mergerequests

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"time"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// Mergeability says if the merge button can work now.
type Mergeability struct {
	State     string   `json:"state"` // "ok", "conflict", "merged", "noSource", "noTarget"
	Conflicts []string `json:"conflicts,omitempty"`
	TargetSHA string   `json:"-"`
	HeadSHA   string   `json:"-"`
	Tree      string   `json:"-"`
}

// CheckMerge merges the two branches in memory. Nothing is written to any branch.
func CheckMerge(ctx context.Context, dir string, m *MR) Mergeability {
	head := BranchSHA(ctx, dir, m.SourceBranch)
	if head == "" {
		return Mergeability{State: "noSource"}
	}
	target := BranchSHA(ctx, dir, m.TargetBranch)
	if target == "" {
		return Mergeability{State: "noTarget"}
	}
	if MergeBase(ctx, dir, target, head) == head {
		return Mergeability{State: "merged", HeadSHA: head, TargetSHA: target}
	}
	out, err := gitcmd.Exec(ctx, dir, 30*time.Second, nil, "", "merge-tree", "--write-tree", "--name-only", "--no-messages", "--end-of-options", target, head)
	lines := strings.Split(strings.TrimSpace(string(out)), "\n")
	var exitErr *exec.ExitError
	if errors.As(err, &exitErr) && exitErr.ExitCode() == 1 {
		conflicts := []string{}
		for _, l := range lines[1:] {
			if l != "" {
				conflicts = append(conflicts, l)
			}
		}
		return Mergeability{State: "conflict", Conflicts: conflicts, HeadSHA: head, TargetSHA: target}
	}
	if err != nil || len(lines) == 0 {
		return Mergeability{State: "conflict", HeadSHA: head, TargetSHA: target}
	}
	return Mergeability{State: "ok", Tree: lines[0], HeadSHA: head, TargetSHA: target}
}

type MergeInput struct {
	DeleteSource bool `json:"deleteSource"`
}

// Merge makes a merge commit on the target branch, like GitLab's default. It returns the changed refs,
// so the caller can send push webhooks.
func Merge(ctx context.Context, conn *sql.DB, repo *repos.Repo, role repos.Role, viewer *httpx.Viewer, m *MR, in MergeInput) ([]repos.RefChange, error) {
	if viewer == nil {
		return nil, httpx.Unauthorized()
	}
	if role < repos.RoleWrite {
		return nil, httpx.Forbidden()
	}
	if repo.IsMirror() {
		return nil, httpx.BadRequest("A mirror cannot merge. Merge in the source repository")
	}
	if m.State != "open" {
		return nil, httpx.BadRequest("Only an open merge request can be merged")
	}
	check := CheckMerge(ctx, repo.Dir, m)
	switch check.State {
	case "conflict":
		return nil, httpx.Conflict("The branches have conflicts. Merge the target into the source branch locally, then push")
	case "noSource", "noTarget":
		return nil, httpx.BadRequest("A branch of this merge request is gone")
	case "merged":
		return nil, httpx.BadRequest("The target branch already has these commits")
	}

	var email string
	if err := conn.QueryRowContext(ctx, "SELECT email FROM users WHERE id = ?", viewer.UserID).Scan(&email); err != nil {
		return nil, err
	}
	who := []string{
		"GIT_AUTHOR_NAME=" + viewer.Username, "GIT_AUTHOR_EMAIL=" + email,
		"GIT_COMMITTER_NAME=" + viewer.Username, "GIT_COMMITTER_EMAIL=" + email,
	}
	msg := fmt.Sprintf("Merge branch '%s' into '%s'\n\n%s\n\nMerge request !%d\n", m.SourceBranch, m.TargetBranch, m.Title, m.Number)
	out, err := gitcmd.Exec(ctx, repo.Dir, 30*time.Second, who, msg, "commit-tree", check.Tree, "-p", check.TargetSHA, "-p", check.HeadSHA)
	if err != nil {
		return nil, err
	}
	mergeSHA := strings.TrimSpace(string(out))
	// The old value makes this a compare-and-swap. A push that lands in between makes it fail instead of losing commits.
	if _, err := gitcmd.Exec(ctx, repo.Dir, 30*time.Second, nil, "", "update-ref", "-m", "merge request", "refs/heads/"+m.TargetBranch, mergeSHA, check.TargetSHA); err != nil {
		return nil, httpx.Conflict("The target branch moved while merging. Try again")
	}
	changes := []repos.RefChange{{Ref: "refs/heads/" + m.TargetBranch, Before: check.TargetSHA, After: mergeSHA}}
	if in.DeleteSource {
		if _, err := gitcmd.Exec(ctx, repo.Dir, 30*time.Second, nil, "", "update-ref", "-d", "refs/heads/"+m.SourceBranch, check.HeadSHA); err == nil {
			changes = append(changes, repos.RefChange{Ref: "refs/heads/" + m.SourceBranch, Before: check.HeadSHA, After: repos.ZeroSHA})
		}
	}

	now := time.Now().Unix()
	base := MergeBase(ctx, repo.Dir, check.TargetSHA, check.HeadSHA)
	_, err = conn.ExecContext(ctx, `UPDATE merge_requests SET state = 'merged', merge_sha = ?, merged_by = ?, head_sha = ?, base_sha = ?,
  closed_at = ?, updated_at = ? WHERE id = ?`, mergeSHA, viewer.UserID, check.HeadSHA, base, now, now, m.ID)
	if err != nil {
		return nil, err
	}
	repos.MarkPushed(ctx, conn, repo.ID)
	return changes, nil
}
