package repos

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"plaingit/internal/accounts"
	"plaingit/internal/platform/httpx"
)

// A workspace for a team is a namespace of kind "org". Members can create repos in it and get write access
// to all its repos. Owners also manage members and settings, and get admin access to its repos. Every user
// also has a personal workspace: their own user namespace.

type Group struct {
	Slug string `json:"slug"`
	Name string `json:"name"`
	Role string `json:"role"`
}

type GroupMember struct {
	UserID   int64  `json:"userId"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

type CreateGroupInput struct {
	Slug string `json:"slug"`
	Name string `json:"name"`
}

func CreateGroup(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, in CreateGroupInput) (*Group, error) {
	if viewer == nil {
		return nil, httpx.Unauthorized()
	}
	in.Slug = strings.ToLower(strings.TrimSpace(in.Slug))
	in.Name = strings.TrimSpace(in.Name)
	if !accounts.ValidSlug(in.Slug) {
		return nil, httpx.BadRequest("The workspace path can use a to z, 0 to 9 and dashes, up to 39 characters")
	}
	if in.Name == "" {
		in.Name = in.Slug
	}
	if len(in.Name) > 80 {
		return nil, httpx.BadRequest("The workspace name can have up to 80 characters")
	}
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, "INSERT INTO namespaces (slug, kind, display_name, created_at) VALUES (?, 'org', ?, ?)", in.Slug, in.Name, time.Now().Unix())
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, httpx.Conflict("That path is taken by a user or another workspace")
		}
		return nil, err
	}
	nsID, _ := res.LastInsertId()
	if _, err := tx.ExecContext(ctx, "INSERT INTO org_members (namespace_id, user_id, role) VALUES (?, ?, 'owner')", nsID, viewer.UserID); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &Group{Slug: in.Slug, Name: in.Name, Role: "owner"}, nil
}

// ListGroups returns the groups the viewer belongs to.
func ListGroups(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer) ([]Group, error) {
	rows, err := conn.QueryContext(ctx, `SELECT n.slug, n.display_name, m.role FROM org_members m JOIN namespaces n ON n.id = m.namespace_id
WHERE m.user_id = ? ORDER BY n.slug`, viewer.UserID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Group{}
	for rows.Next() {
		var g Group
		if err := rows.Scan(&g.Slug, &g.Name, &g.Role); err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

// GroupRole is "owner", "member" or "". Site admins count as owners.
func GroupRole(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, nsID int64) string {
	if viewer == nil {
		return ""
	}
	if viewer.IsAdmin {
		return "owner"
	}
	var role string
	conn.QueryRowContext(ctx, "SELECT role FROM org_members WHERE namespace_id = ? AND user_id = ?", nsID, viewer.UserID).Scan(&role)
	return role
}

func ListGroupMembers(ctx context.Context, conn *sql.DB, nsID int64) ([]GroupMember, error) {
	rows, err := conn.QueryContext(ctx, `SELECT m.user_id, n.slug, m.role FROM org_members m JOIN users u ON u.id = m.user_id
JOIN namespaces n ON n.id = u.namespace_id WHERE m.namespace_id = ? ORDER BY m.role DESC, n.slug`, nsID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GroupMember{}
	for rows.Next() {
		var m GroupMember
		if err := rows.Scan(&m.UserID, &m.Username, &m.Role); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func requireOwner(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, ns *Namespace) error {
	if ns.Kind != "org" {
		return httpx.NotFound()
	}
	if GroupRole(ctx, conn, viewer, ns.ID) != "owner" {
		return httpx.Forbidden()
	}
	return nil
}

func countOwners(ctx context.Context, conn *sql.DB, nsID int64) int {
	var n int
	conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM org_members WHERE namespace_id = ? AND role = 'owner'", nsID).Scan(&n)
	return n
}

// SetGroupMember adds a user or changes their role. A group always keeps at least one owner.
func SetGroupMember(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, ns *Namespace, username, role string) error {
	if err := requireOwner(ctx, conn, viewer, ns); err != nil {
		return err
	}
	if role != "member" && role != "owner" {
		return httpx.BadRequest("Role must be member or owner")
	}
	var userID int64
	err := conn.QueryRowContext(ctx, "SELECT u.id FROM users u JOIN namespaces n ON n.id = u.namespace_id WHERE n.slug = ?",
		strings.ToLower(strings.TrimSpace(username))).Scan(&userID)
	if errors.Is(err, sql.ErrNoRows) {
		return httpx.BadRequest("No user with that username")
	}
	if err != nil {
		return err
	}
	var current string
	conn.QueryRowContext(ctx, "SELECT role FROM org_members WHERE namespace_id = ? AND user_id = ?", ns.ID, userID).Scan(&current)
	if current == "owner" && role != "owner" && countOwners(ctx, conn, ns.ID) <= 1 {
		return httpx.BadRequest("A workspace needs at least one owner")
	}
	_, err = conn.ExecContext(ctx, `INSERT INTO org_members (namespace_id, user_id, role) VALUES (?, ?, ?)
ON CONFLICT (namespace_id, user_id) DO UPDATE SET role = excluded.role`, ns.ID, userID, role)
	return err
}

func RemoveGroupMember(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, ns *Namespace, userID int64) error {
	if err := requireOwner(ctx, conn, viewer, ns); err != nil {
		return err
	}
	var role string
	conn.QueryRowContext(ctx, "SELECT role FROM org_members WHERE namespace_id = ? AND user_id = ?", ns.ID, userID).Scan(&role)
	if role == "owner" && countOwners(ctx, conn, ns.ID) <= 1 {
		return httpx.BadRequest("A workspace needs at least one owner")
	}
	_, err := conn.ExecContext(ctx, "DELETE FROM org_members WHERE namespace_id = ? AND user_id = ?", ns.ID, userID)
	return err
}

func UpdateGroup(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, ns *Namespace, name string) error {
	if err := requireOwner(ctx, conn, viewer, ns); err != nil {
		return err
	}
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 80 {
		return httpx.BadRequest("The workspace name can have up to 80 characters")
	}
	_, err := conn.ExecContext(ctx, "UPDATE namespaces SET display_name = ? WHERE id = ?", name, ns.ID)
	return err
}

// DeleteGroup works only for an empty workspace, so no repo is deleted by accident.
func DeleteGroup(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, ns *Namespace) error {
	if err := requireOwner(ctx, conn, viewer, ns); err != nil {
		return err
	}
	var n int
	conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM repos WHERE namespace_id = ?", ns.ID).Scan(&n)
	if n > 0 {
		return httpx.BadRequest("Delete or move the workspace's repositories first")
	}
	_, err := conn.ExecContext(ctx, "DELETE FROM namespaces WHERE id = ?", ns.ID)
	return err
}
