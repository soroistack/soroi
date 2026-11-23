package mergerequests

import (
	"context"
	"database/sql"
	"strings"
	"time"

	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

type Comment struct {
	ID        int64  `json:"id"`
	Author    string `json:"author"`
	Body      string `json:"body"`
	Path      string `json:"path,omitempty"`
	Side      string `json:"side,omitempty"`
	Line      int    `json:"line,omitempty"`
	CommitSHA string `json:"commitSha,omitempty"`
	CreatedAt int64  `json:"createdAt"`
	HTML      string `json:"html"`
}

type CommentInput struct {
	Body string `json:"body"`
	Path string `json:"path"`
	Side string `json:"side"`
	Line int    `json:"line"`
}

func ListComments(ctx context.Context, conn *sql.DB, mrID int64) ([]Comment, error) {
	rows, err := conn.QueryContext(ctx, `SELECT c.id, COALESCE(n.slug, ''), c.body, c.path, c.side, c.line, c.commit_sha, c.created_at
FROM mr_comments c LEFT JOIN users u ON u.id = c.author_id LEFT JOIN namespaces n ON n.id = u.namespace_id
WHERE c.mr_id = ? ORDER BY c.id`, mrID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Comment{}
	for rows.Next() {
		var c Comment
		if err := rows.Scan(&c.ID, &c.Author, &c.Body, &c.Path, &c.Side, &c.Line, &c.CommitSHA, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// AddComment adds a general comment, or a line comment when Path is set. Anyone who can read the repo can comment.
func AddComment(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, m *MR, in CommentInput) error {
	if viewer == nil {
		return httpx.Unauthorized()
	}
	in.Body = strings.TrimSpace(in.Body)
	if in.Body == "" || len(in.Body) > 20000 {
		return httpx.BadRequest("Write a comment, up to 20000 characters")
	}
	if in.Path != "" && ((in.Side != "old" && in.Side != "new") || in.Line < 1) {
		return httpx.BadRequest("A line comment needs a side (old or new) and a line number")
	}
	if in.Path == "" {
		in.Side, in.Line = "", 0
	}
	_, err := conn.ExecContext(ctx, "INSERT INTO mr_comments (mr_id, author_id, body, path, side, line, commit_sha, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		m.ID, viewer.UserID, in.Body, in.Path, in.Side, in.Line, m.HeadSHA, time.Now().Unix())
	if err != nil {
		return err
	}
	conn.ExecContext(ctx, "UPDATE merge_requests SET updated_at = ? WHERE id = ?", time.Now().Unix(), m.ID)
	return nil
}

// DeleteComment lets the author remove their comment. A repo admin can remove any comment.
func DeleteComment(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, role repos.Role, m *MR, commentID int64) error {
	if viewer == nil {
		return httpx.Unauthorized()
	}
	if role >= repos.RoleAdmin {
		_, err := conn.ExecContext(ctx, "DELETE FROM mr_comments WHERE id = ? AND mr_id = ?", commentID, m.ID)
		return err
	}
	_, err := conn.ExecContext(ctx, "DELETE FROM mr_comments WHERE id = ? AND mr_id = ? AND author_id = ?", commentID, m.ID, viewer.UserID)
	return err
}

type Approval struct {
	Username  string `json:"username"`
	HeadSHA   string `json:"headSha"`
	CreatedAt int64  `json:"createdAt"`
}

func ListApprovals(ctx context.Context, conn *sql.DB, mrID int64) ([]Approval, error) {
	rows, err := conn.QueryContext(ctx, `SELECT n.slug, a.head_sha, a.created_at FROM mr_approvals a
JOIN users u ON u.id = a.user_id JOIN namespaces n ON n.id = u.namespace_id WHERE a.mr_id = ? ORDER BY a.created_at`, mrID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Approval{}
	for rows.Next() {
		var a Approval
		if err := rows.Scan(&a.Username, &a.HeadSHA, &a.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// SetApproval approves or takes back an approval. Approving needs write access, and the author cannot approve their own MR.
func SetApproval(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, role repos.Role, m *MR, approve bool) error {
	if viewer == nil {
		return httpx.Unauthorized()
	}
	if !approve {
		_, err := conn.ExecContext(ctx, "DELETE FROM mr_approvals WHERE mr_id = ? AND user_id = ?", m.ID, viewer.UserID)
		return err
	}
	if role < repos.RoleWrite {
		return httpx.Forbidden()
	}
	if m.AuthorID != nil && *m.AuthorID == viewer.UserID {
		return httpx.BadRequest("You cannot approve your own merge request")
	}
	if m.State != "open" {
		return httpx.BadRequest("Only an open merge request can be approved")
	}
	_, err := conn.ExecContext(ctx, `INSERT INTO mr_approvals (mr_id, user_id, head_sha, created_at) VALUES (?, ?, ?, ?)
ON CONFLICT (mr_id, user_id) DO UPDATE SET head_sha = excluded.head_sha, created_at = excluded.created_at`,
		m.ID, viewer.UserID, m.HeadSHA, time.Now().Unix())
	return err
}
