package repos

import (
	"context"
	"database/sql"
	"errors"

	"plaingit/internal/platform/httpx"
)

type Namespace struct {
	ID          int64  `json:"-"`
	Slug        string `json:"slug"`
	Kind        string `json:"kind"`
	DisplayName string `json:"displayName"`
}

func NamespaceByID(ctx context.Context, conn *sql.DB, id int64) (*Namespace, error) {
	var n Namespace
	err := conn.QueryRowContext(ctx, "SELECT id, slug, kind, display_name FROM namespaces WHERE id = ?", id).Scan(&n.ID, &n.Slug, &n.Kind, &n.DisplayName)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	return &n, err
}

// CanManage reports if the viewer manages the namespace: their own user namespace, a group they own,
// or any namespace for a site admin.
func CanManage(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer, ns *Namespace) bool {
	if viewer == nil {
		return false
	}
	if viewer.IsAdmin || viewer.NamespaceID == ns.ID {
		return true
	}
	return ns.Kind == "org" && GroupRole(ctx, conn, viewer, ns.ID) == "owner"
}

func FindNamespace(ctx context.Context, conn *sql.DB, slug string) (*Namespace, error) {
	var n Namespace
	err := conn.QueryRowContext(ctx, "SELECT id, slug, kind, display_name FROM namespaces WHERE slug = ?", slug).
		Scan(&n.ID, &n.Slug, &n.Kind, &n.DisplayName)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	return &n, err
}

// CreatableNamespaces lists where the viewer can create repos: their own namespace and orgs they belong to.
func CreatableNamespaces(ctx context.Context, conn *sql.DB, viewer *httpx.Viewer) ([]string, error) {
	rows, err := conn.QueryContext(ctx, `SELECT n.slug FROM namespaces n WHERE n.id = ?1
UNION ALL SELECT n.slug FROM namespaces n JOIN org_members m ON m.namespace_id = n.id WHERE m.user_id = ?2 ORDER BY 1`,
		viewer.NamespaceID, viewer.UserID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{viewer.Username}
	for rows.Next() {
		var s string
		rows.Scan(&s)
		if s != viewer.Username {
			out = append(out, s)
		}
	}
	return out, rows.Err()
}

func ListPublic(ctx context.Context, conn *sql.DB, dataDir string) ([]Repo, error) {
	return list(ctx, conn, dataDir, "WHERE r.is_private = 0 ORDER BY COALESCE(r.pushed_at, r.created_at) DESC LIMIT 100")
}

func ListMirrors(ctx context.Context, conn *sql.DB, dataDir string) ([]Repo, error) {
	return list(ctx, conn, dataDir, "WHERE r.mirror_url != '' ORDER BY r.id")
}
