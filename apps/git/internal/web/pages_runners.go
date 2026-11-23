package web

import (
	"context"
	"strings"

	"plaingit/internal/pipelines"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// RunnersView is everything on the Runners page: the viewer's runners, their usage, the token to add
// one, and the projects a runner can be pointed at.
type RunnersView struct {
	Token    string                 `json:"token"`
	Runners  []pipelines.Runner     `json:"runners"`
	Usage    pipelines.Usage        `json:"usage"`
	Projects []pipelines.ProjectRef `json:"projects"`
	IsAdmin  bool                   `json:"isAdmin"`
	BaseURL  string                 `json:"baseUrl"`
}

// pushableProjects lists the repos the viewer can push to. Only these can be given to a runner.
func (a *App) pushableProjects(ctx context.Context, viewer *httpx.Viewer) ([]pipelines.ProjectRef, error) {
	list, err := repos.ListForViewer(ctx, a.db, a.cfg.DataDir, viewer)
	if err != nil {
		return nil, err
	}
	out := []pipelines.ProjectRef{}
	for i := range list {
		role, err := repos.RoleFor(ctx, a.db, viewer, &list[i])
		if err != nil {
			return nil, err
		}
		if role >= repos.RoleWrite && !list[i].IsMirror() {
			out = append(out, pipelines.ProjectRef{ID: list[i].ID, FullName: list[i].Namespace + "/" + list[i].Name})
		}
	}
	return out, nil
}

func (a *App) runnersView(ctx context.Context, viewer *httpx.Viewer) (*RunnersView, error) {
	nsID := viewer.NamespaceID
	token, err := a.pipelines.RegistrationToken(ctx, &nsID)
	if err != nil {
		return nil, err
	}
	list, err := a.pipelines.ListRunners(ctx, viewer.UserID, viewer.IsAdmin)
	if err != nil {
		return nil, err
	}
	projects, err := a.pushableProjects(ctx, viewer)
	if err != nil {
		return nil, err
	}
	return &RunnersView{
		Token: token, Runners: list, Projects: projects, IsAdmin: viewer.IsAdmin,
		Usage:   pipelines.SumUsage(list, a.pipelines.WaitingJobs(ctx, viewer.UserID, viewer.IsAdmin)),
		BaseURL: strings.TrimRight(a.cfg.BaseURL, "/"),
	}, nil
}
