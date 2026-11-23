package mergerequests

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

type MR struct {
	ID           int64  `json:"-"`
	RepoID       int64  `json:"-"`
	Number       int64  `json:"number"`
	Title        string `json:"title"`
	Description  string `json:"description"`
	SourceBranch string `json:"sourceBranch"`
	TargetBranch string `json:"targetBranch"`
	State        string `json:"state"`
	Author       string `json:"author"`
	AuthorID     *int64 `json:"-"`
	HeadSHA      string `json:"headSha"`
	BaseSHA      string `json:"baseSha"`
	MergeSHA     string `json:"mergeSha,omitempty"`
	MergedBy     string `json:"mergedBy,omitempty"`
	CreatedAt    int64  `json:"createdAt"`
	UpdatedAt    int64  `json:"updatedAt"`
	ClosedAt     *int64 `json:"closedAt"`
}

const mrSelect = `SELECT m.id, m.repo_id, m.number, m.title, m.description, m.source_branch, m.target_branch, m.state,
  COALESCE(an.slug, ''), m.author_id, m.head_sha, m.base_sha, m.merge_sha, COALESCE(mn.slug, ''), m.created_at, m.updated_at, m.closed_at
FROM merge_requests m
LEFT JOIN users au ON au.id = m.author_id LEFT JOIN namespaces an ON an.id = au.namespace_id
LEFT JOIN users mu ON mu.id = m.merged_by LEFT JOIN namespaces mn ON mn.id = mu.namespace_id `

func scan(s func(...any) error) (*MR, error) {
	var m MR
	err := s(&m.ID, &m.RepoID, &m.Number, &m.Title, &m.Description, &m.SourceBranch, &m.TargetBranch, &m.State,
		&m.Author, &m.AuthorID, &m.HeadSHA, &m.BaseSHA, &m.MergeSHA, &m.MergedBy, &m.CreatedAt, &m.UpdatedAt, &m.ClosedAt)
	return &m, err
}

func Get(ctx context.Context, conn *sql.DB, repoID, number int64) (*MR, error) {
	m, err := scan(conn.QueryRowContext(ctx, mrSelect+"WHERE m.repo_id = ? AND m.number = ?", repoID, number).Scan)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	return m, err
}

func query(ctx context.Context, conn *sql.DB, where string, args ...any) ([]MR, error) {
	rows, err := conn.QueryContext(ctx, mrSelect+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []MR{}
	for rows.Next() {
		m, err := scan(rows.Scan)
		if err != nil {
			return nil, err
		}
		out = append(out, *m)
	}
	return out, rows.Err()
}

// List returns the repo's MRs in one state, newest first. An empty state means all.
func List(ctx context.Context, conn *sql.DB, repoID int64, state string) ([]MR, error) {
	if state == "" {
		return query(ctx, conn, "WHERE m.repo_id = ? ORDER BY m.number DESC LIMIT 200", repoID)
	}
	return query(ctx, conn, "WHERE m.repo_id = ? AND m.state = ? ORDER BY m.number DESC LIMIT 200", repoID, state)
}

func CountByState(ctx context.Context, conn *sql.DB, repoID int64) (map[string]int, error) {
	rows, err := conn.QueryContext(ctx, "SELECT state, COUNT(*) FROM merge_requests WHERE repo_id = ? GROUP BY state", repoID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{"open": 0, "merged": 0, "closed": 0}
	for rows.Next() {
		var s string
		var n int
		rows.Scan(&s, &n)
		out[s] = n
	}
	return out, rows.Err()
}

func CountOpen(ctx context.Context, conn *sql.DB, repoID int64) int {
	var n int
	conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM merge_requests WHERE repo_id = ? AND state = 'open'", repoID).Scan(&n)
	return n
}

// BranchSHA returns the commit a branch points at, or "" when the branch does not exist.
func BranchSHA(ctx context.Context, dir, branch string) string {
	out, err := gitcmd.Output(ctx, dir, "rev-parse", "--verify", "--quiet", "--end-of-options", "refs/heads/"+branch+"^{commit}")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

func MergeBase(ctx context.Context, dir, a, b string) string {
	out, err := gitcmd.Output(ctx, dir, "merge-base", "--end-of-options", a, b)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

type CreateInput struct {
	Title        string `json:"title"`
	Description  string `json:"description"`
	SourceBranch string `json:"sourceBranch"`
	TargetBranch string `json:"targetBranch"`
}

func Create(ctx context.Context, conn *sql.DB, repo *repos.Repo, role repos.Role, viewer *httpx.Viewer, in CreateInput) (*MR, error) {
	if viewer == nil {
		return nil, httpx.Unauthorized()
	}
	if role < repos.RoleWrite {
		return nil, httpx.Forbidden()
	}
	in.Title = strings.TrimSpace(in.Title)
	if in.Title == "" || len(in.Title) > 255 {
		return nil, httpx.BadRequest("Give the merge request a title, up to 255 characters")
	}
	if in.SourceBranch == in.TargetBranch {
		return nil, httpx.BadRequest("Pick two different branches")
	}
	head := BranchSHA(ctx, repo.Dir, in.SourceBranch)
	target := BranchSHA(ctx, repo.Dir, in.TargetBranch)
	if head == "" || target == "" {
		return nil, httpx.BadRequest("Both branches must exist")
	}
	base := MergeBase(ctx, repo.Dir, target, head)
	if base == head {
		return nil, httpx.BadRequest(fmt.Sprintf("%s has no commits that %s does not have", in.SourceBranch, in.TargetBranch))
	}

	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var existing int64
	err = tx.QueryRowContext(ctx, "SELECT number FROM merge_requests WHERE repo_id = ? AND source_branch = ? AND target_branch = ? AND state = 'open'",
		repo.ID, in.SourceBranch, in.TargetBranch).Scan(&existing)
	if err == nil {
		return nil, httpx.Conflict(fmt.Sprintf("Merge request !%d already merges these branches", existing))
	}
	var number int64
	if err := tx.QueryRowContext(ctx, "UPDATE repos SET next_mr_number = next_mr_number + 1 WHERE id = ? RETURNING next_mr_number - 1", repo.ID).Scan(&number); err != nil {
		return nil, err
	}
	now := time.Now().Unix()
	_, err = tx.ExecContext(ctx, `INSERT INTO merge_requests (repo_id, number, author_id, title, description, source_branch, target_branch, head_sha, base_sha, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, repo.ID, number, viewer.UserID, in.Title, strings.TrimSpace(in.Description),
		in.SourceBranch, in.TargetBranch, head, base, now, now)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return Get(ctx, conn, repo.ID, number)
}

type UpdateInput struct {
	Title       *string `json:"title"`
	Description *string `json:"description"`
	State       *string `json:"state"`
}

// Update edits the title or description, or closes and reopens the MR. The author can do this too.
// It returns the webhook action, or "" when the state did not change.
func Update(ctx context.Context, conn *sql.DB, repo *repos.Repo, role repos.Role, viewer *httpx.Viewer, m *MR, in UpdateInput) (string, error) {
	if viewer == nil {
		return "", httpx.Unauthorized()
	}
	isAuthor := m.AuthorID != nil && *m.AuthorID == viewer.UserID
	if role < repos.RoleWrite && !isAuthor {
		return "", httpx.Forbidden()
	}
	if m.State == "merged" && in.State != nil {
		return "", httpx.BadRequest("A merged merge request cannot change state")
	}
	now := time.Now().Unix()
	if in.Title != nil {
		t := strings.TrimSpace(*in.Title)
		if t == "" || len(t) > 255 {
			return "", httpx.BadRequest("Give the merge request a title, up to 255 characters")
		}
		if _, err := conn.ExecContext(ctx, "UPDATE merge_requests SET title = ?, updated_at = ? WHERE id = ?", t, now, m.ID); err != nil {
			return "", err
		}
	}
	if in.Description != nil {
		if _, err := conn.ExecContext(ctx, "UPDATE merge_requests SET description = ?, updated_at = ? WHERE id = ?", strings.TrimSpace(*in.Description), now, m.ID); err != nil {
			return "", err
		}
	}
	if in.State == nil || *in.State == m.State {
		return "", nil
	}
	switch *in.State {
	case "closed":
		_, err := conn.ExecContext(ctx, "UPDATE merge_requests SET state = 'closed', closed_at = ?, updated_at = ? WHERE id = ?", now, now, m.ID)
		return "closed", err
	case "open":
		head := BranchSHA(ctx, repo.Dir, m.SourceBranch)
		if head == "" {
			return "", httpx.BadRequest("The source branch is gone. Push it again to reopen")
		}
		var other int
		conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM merge_requests WHERE repo_id = ? AND source_branch = ? AND target_branch = ? AND state = 'open'",
			repo.ID, m.SourceBranch, m.TargetBranch).Scan(&other)
		if other > 0 {
			return "", httpx.Conflict("Another open merge request already merges these branches")
		}
		_, err := conn.ExecContext(ctx, "UPDATE merge_requests SET state = 'open', closed_at = NULL, head_sha = ?, updated_at = ? WHERE id = ?", head, now, m.ID)
		return "reopened", err
	}
	return "", httpx.BadRequest("State must be open or closed")
}
