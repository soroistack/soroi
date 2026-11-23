package repos

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"plaingit/internal/platform/httpx"
)

type Role int

const (
	RoleNone Role = iota
	RoleRead
	RoleWrite
	RoleAdmin
)

func (r Role) String() string {
	return [...]string{"none", "read", "write", "admin"}[r]
}

func parseRole(s string) (Role, bool) {
	switch s {
	case "read":
		return RoleRead, true
	case "write":
		return RoleWrite, true
	case "admin":
		return RoleAdmin, true
	}
	return RoleNone, false
}

// RoleFor returns the highest role the viewer has. Owners, org owners and site admins get admin.
// Org members get write. Anyone gets read on a public repo.
func RoleFor(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, r *Repo) (Role, error) {
	best := RoleNone
	if !r.IsPrivate {
		best = RoleRead
	}
	if viewer == nil {
		return best, nil
	}
	if viewer.IsAdmin || viewer.NamespaceID == r.NamespaceID {
		return RoleAdmin, nil
	}
	if r.NsKind == "org" {
		var orgRole string
		err := conn.QueryRowContext(ctx, "SELECT role FROM org_members WHERE namespace_id = ? AND user_id = ?", r.NamespaceID, viewer.UserID).Scan(&orgRole)
		if err == nil {
			if orgRole == "owner" {
				return RoleAdmin, nil
			}
			best = max(best, RoleWrite)
		} else if !errors.Is(err, sql.ErrNoRows) {
			return RoleNone, err
		}
	}
	var collab string
	err := conn.QueryRowContext(ctx, "SELECT role FROM collaborators WHERE repo_id = ? AND user_id = ?", r.ID, viewer.UserID).Scan(&collab)
	if err == nil {
		role, _ := parseRole(collab)
		best = max(best, role)
	} else if !errors.Is(err, sql.ErrNoRows) {
		return RoleNone, err
	}
	return best, nil
}

type Collaborator struct {
	UserID   int64  `json:"userId"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

func ListCollaborators(ctx context.Context, conn *sql.DB, repoID int64) ([]Collaborator, error) {
	rows, err := conn.QueryContext(ctx, `SELECT c.user_id, n.slug, c.role FROM collaborators c
JOIN users u ON u.id = c.user_id JOIN namespaces n ON n.id = u.namespace_id
WHERE c.repo_id = ? ORDER BY n.slug`, repoID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Collaborator{}
	for rows.Next() {
		var c Collaborator
		if err := rows.Scan(&c.UserID, &c.Username, &c.Role); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// SetCollaborator adds the user or changes their role.
func SetCollaborator(ctx context.Context, conn *sql.DB, r *Repo, role Role, username, newRole string) error {
	if role < RoleAdmin {
		return httpx.Forbidden()
	}
	if _, ok := parseRole(newRole); !ok {
		return httpx.BadRequest("Role must be read, write or admin")
	}
	var userID, nsID int64
	err := conn.QueryRowContext(ctx, "SELECT u.id, u.namespace_id FROM users u JOIN namespaces n ON n.id = u.namespace_id WHERE n.slug = ?",
		strings.TrimSpace(strings.ToLower(username))).Scan(&userID, &nsID)
	if errors.Is(err, sql.ErrNoRows) {
		return httpx.BadRequest("No user with that username")
	}
	if err != nil {
		return err
	}
	if nsID == r.NamespaceID {
		return httpx.BadRequest("The owner already has full access")
	}
	_, err = conn.ExecContext(ctx, `INSERT INTO collaborators (repo_id, user_id, role) VALUES (?, ?, ?)
ON CONFLICT (repo_id, user_id) DO UPDATE SET role = excluded.role`, r.ID, userID, newRole)
	return err
}

func RemoveCollaborator(ctx context.Context, conn *sql.DB, r *Repo, role Role, userID int64) error {
	if role < RoleAdmin {
		return httpx.Forbidden()
	}
	_, err := conn.ExecContext(ctx, "DELETE FROM collaborators WHERE repo_id = ? AND user_id = ?", r.ID, userID)
	return err
}
