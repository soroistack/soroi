package web

import (
	"context"

	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// Workspace is a place that owns repositories and runners. Every user has a personal one, their own
// account, and can create more for teams.
type Workspace struct {
	Slug     string `json:"slug"`
	Name     string `json:"name"`
	Role     string `json:"role"`
	Personal bool   `json:"personal,omitempty"`
}

// workspacesOf lists the viewer's personal workspace first, then the team workspaces they belong to.
func (a *App) workspacesOf(ctx context.Context, viewer *httpx.Viewer) ([]Workspace, error) {
	out := []Workspace{{Slug: viewer.Username, Name: viewer.Username, Role: "owner", Personal: true}}
	groups, err := repos.ListGroups(ctx, a.db, viewer)
	if err != nil {
		return nil, err
	}
	for _, g := range groups {
		out = append(out, Workspace{Slug: g.Slug, Name: g.Name, Role: g.Role})
	}
	return out, nil
}
