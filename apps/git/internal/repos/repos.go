package repos

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

var namePattern = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$`)

type Repo struct {
	ID          int64  `json:"id"`
	NamespaceID int64  `json:"-"`
	Namespace   string `json:"namespace"`
	NsKind      string `json:"-"`
	Name        string `json:"name"`
	Description string `json:"description"`
	IsPrivate   bool   `json:"isPrivate"`
	CreatedAt   int64  `json:"createdAt"`
	PushedAt    *int64 `json:"pushedAt"`
	Dir         string `json:"-"`

	MirrorURL      string `json:"mirrorUrl,omitempty"`
	MirrorToken    string `json:"-"`
	MirrorSyncedAt *int64 `json:"mirrorSyncedAt,omitempty"`
	MirrorError    string `json:"mirrorError,omitempty"`
}

func (r *Repo) IsMirror() bool { return r.MirrorURL != "" }

// Repos live on disk by id, so a rename or a namespace move never touches the files.
func DirFor(dataDir string, id int64) string {
	return filepath.Join(dataDir, "repos", fmt.Sprintf("%d.git", id))
}

func validName(name string) bool {
	return namePattern.MatchString(name) && !strings.HasSuffix(strings.ToLower(name), ".git")
}

type CreateInput struct {
	Namespace   string `json:"namespace"`
	Name        string `json:"name"`
	Description string `json:"description"`
	IsPrivate   bool   `json:"isPrivate"`
}

func Create(ctx context.Context, conn *sql.DB, dataDir string, viewer *httpx.Viewer, in CreateInput) (*Repo, error) {
	if viewer == nil {
		return nil, httpx.Unauthorized()
	}
	in.Name = strings.TrimSpace(in.Name)
	if !validName(in.Name) {
		return nil, httpx.BadRequest("Name can use letters, digits, dots, dashes and underscores, and cannot end in .git")
	}
	if in.Namespace == "" {
		in.Namespace = viewer.Username
	}
	var nsID int64
	var kind string
	err := conn.QueryRowContext(ctx, "SELECT id, kind FROM namespaces WHERE slug = ?", in.Namespace).Scan(&nsID, &kind)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	if err != nil {
		return nil, err
	}
	if !canCreateIn(ctx, conn, viewer, nsID, kind) {
		return nil, httpx.Forbidden()
	}

	now := time.Now().Unix()
	res, err := conn.ExecContext(ctx, "INSERT INTO repos (namespace_id, name, description, is_private, created_at) VALUES (?, ?, ?, ?, ?)",
		nsID, in.Name, strings.TrimSpace(in.Description), in.IsPrivate, now)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, httpx.Conflict("A repo with this name already exists")
		}
		return nil, err
	}
	id, _ := res.LastInsertId()
	dir := DirFor(dataDir, id)
	if err := gitcmd.InitBare(ctx, dir); err != nil {
		conn.ExecContext(ctx, "DELETE FROM repos WHERE id = ?", id)
		return nil, err
	}
	return &Repo{ID: id, NamespaceID: nsID, Namespace: in.Namespace, NsKind: kind, Name: in.Name,
		Description: strings.TrimSpace(in.Description), IsPrivate: in.IsPrivate, CreatedAt: now, Dir: dir}, nil
}

func canCreateIn(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, nsID int64, kind string) bool {
	if viewer.NamespaceID == nsID || viewer.IsAdmin {
		return true
	}
	if kind != "org" {
		return false
	}
	var n int
	conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM org_members WHERE namespace_id = ? AND user_id = ?", nsID, viewer.UserID).Scan(&n)
	return n > 0
}

const repoSelect = `SELECT r.id, r.namespace_id, n.slug, n.kind, r.name, r.description, r.is_private, r.created_at, r.pushed_at,
  r.mirror_url, r.mirror_token, r.mirror_synced_at, r.mirror_error
FROM repos r JOIN namespaces n ON n.id = r.namespace_id `

func scanRepo(scan func(...any) error, dataDir string) (*Repo, error) {
	var r Repo
	if err := scan(&r.ID, &r.NamespaceID, &r.Namespace, &r.NsKind, &r.Name, &r.Description, &r.IsPrivate, &r.CreatedAt, &r.PushedAt,
		&r.MirrorURL, &r.MirrorToken, &r.MirrorSyncedAt, &r.MirrorError); err != nil {
		return nil, err
	}
	r.Dir = DirFor(dataDir, r.ID)
	return &r, nil
}

// Find returns the repo only when the viewer can read it. A hidden repo looks the same as a missing one.
func Find(ctx context.Context, conn *sql.DB, dataDir string, viewer *httpx.Viewer, namespace, name string) (*Repo, Role, error) {
	r, err := scanRepo(conn.QueryRowContext(ctx, repoSelect+"WHERE n.slug = ? AND r.name = ?", namespace, name).Scan, dataDir)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, RoleNone, httpx.NotFound()
	}
	if err != nil {
		return nil, RoleNone, err
	}
	role, err := RoleFor(ctx, conn, viewer, r)
	if err != nil {
		return nil, RoleNone, err
	}
	if role < RoleRead {
		return nil, RoleNone, httpx.NotFound()
	}
	return r, role, nil
}

// visibleClause limits a repo query to what the viewer can read. It adds one ? argument for the user id.
const visibleClause = `(r.is_private = 0
  OR r.namespace_id = (SELECT namespace_id FROM users WHERE id = ?1)
  OR EXISTS (SELECT 1 FROM collaborators c WHERE c.repo_id = r.id AND c.user_id = ?1)
  OR EXISTS (SELECT 1 FROM org_members m WHERE m.namespace_id = r.namespace_id AND m.user_id = ?1)
  OR (SELECT is_admin FROM users WHERE id = ?1) = 1)`

func viewerID(viewer *httpx.Viewer) int64 {
	if viewer == nil {
		return 0
	}
	return viewer.UserID
}

func list(ctx context.Context, conn *sql.DB, dataDir, where string, args ...any) ([]Repo, error) {
	rows, err := conn.QueryContext(ctx, repoSelect+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Repo{}
	for rows.Next() {
		r, err := scanRepo(rows.Scan, dataDir)
		if err != nil {
			return nil, err
		}
		out = append(out, *r)
	}
	return out, rows.Err()
}

func ListInNamespace(ctx context.Context, conn *sql.DB, dataDir string, viewer *httpx.Viewer, nsID int64) ([]Repo, error) {
	return list(ctx, conn, dataDir, "WHERE "+visibleClause+" AND r.namespace_id = ?2 ORDER BY COALESCE(r.pushed_at, r.created_at) DESC", viewerID(viewer), nsID)
}

// ListForViewer returns the repos the viewer owns or works on, newest activity first. Public repos of others are left out.
func ListForViewer(ctx context.Context, conn *sql.DB, dataDir string, viewer *httpx.Viewer) ([]Repo, error) {
	return list(ctx, conn, dataDir, `WHERE r.namespace_id = (SELECT namespace_id FROM users WHERE id = ?1)
  OR EXISTS (SELECT 1 FROM collaborators c WHERE c.repo_id = r.id AND c.user_id = ?1)
  OR EXISTS (SELECT 1 FROM org_members m WHERE m.namespace_id = r.namespace_id AND m.user_id = ?1)
  ORDER BY COALESCE(r.pushed_at, r.created_at) DESC LIMIT 200`, viewerID(viewer))
}

type UpdateInput struct {
	DefaultBranch *string `json:"defaultBranch"`
	Description   *string `json:"description"`
	IsPrivate     *bool   `json:"isPrivate"`
	Name          *string `json:"name"`
}

func Update(ctx context.Context, conn *sql.DB, r *Repo, role Role, in UpdateInput) error {
	if role < RoleAdmin {
		return httpx.Forbidden()
	}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if !validName(name) {
			return httpx.BadRequest("Name can use letters, digits, dots, dashes and underscores, and cannot end in .git")
		}
		if _, err := conn.ExecContext(ctx, "UPDATE repos SET name = ? WHERE id = ?", name, r.ID); err != nil {
			if strings.Contains(err.Error(), "UNIQUE") {
				return httpx.Conflict("A repo with this name already exists")
			}
			return err
		}
	}
	if in.DefaultBranch != nil {
		ref := "refs/heads/" + *in.DefaultBranch
		if _, err := gitcmd.Output(ctx, r.Dir, "rev-parse", "--verify", "--quiet", "--end-of-options", ref); err != nil || strings.HasPrefix(*in.DefaultBranch, "-") {
			return httpx.BadRequest("No branch with that name")
		}
		if _, err := gitcmd.Output(ctx, r.Dir, "symbolic-ref", "HEAD", ref); err != nil {
			return err
		}
	}
	if in.Description != nil {
		if _, err := conn.ExecContext(ctx, "UPDATE repos SET description = ? WHERE id = ?", strings.TrimSpace(*in.Description), r.ID); err != nil {
			return err
		}
	}
	if in.IsPrivate != nil {
		if _, err := conn.ExecContext(ctx, "UPDATE repos SET is_private = ? WHERE id = ?", *in.IsPrivate, r.ID); err != nil {
			return err
		}
	}
	return nil
}

func Delete(ctx context.Context, conn *sql.DB, r *Repo, role Role) error {
	if role < RoleAdmin {
		return httpx.Forbidden()
	}
	if _, err := conn.ExecContext(ctx, "DELETE FROM repos WHERE id = ?", r.ID); err != nil {
		return err
	}
	return os.RemoveAll(r.Dir)
}

func MarkPushed(ctx context.Context, conn *sql.DB, repoID int64) {
	conn.ExecContext(ctx, "UPDATE repos SET pushed_at = ? WHERE id = ?", time.Now().Unix(), repoID)
}

// ByID loads a repo without an access check. Only internal jobs use it, never a request path.
func ByID(ctx context.Context, conn *sql.DB, dataDir string, id int64) (*Repo, error) {
	r, err := scanRepo(conn.QueryRowContext(ctx, repoSelect+"WHERE r.id = ?", id).Scan, dataDir)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	return r, err
}
