package web

import (
	"net/http"
	"strconv"

	"plaingit/internal/platform/httpx"
	"plaingit/internal/webhooks"
)

// API v1 endpoints that manage access, webhooks, imports and runners. docs/api-v1.md describes them.
func (a *App) routeV1Manage(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/user/keys", api(a.apiAddKey, true))
	mux.HandleFunc("PATCH /api/v1/repos/{ns}/{name}/merge_requests/{number}", api(a.v1UpdateMR, true))
	mux.HandleFunc("PUT /api/v1/repos/{ns}/{name}/collaborators", api(a.apiSetCollaborator, true))
	mux.HandleFunc("POST /api/v1/repos/{ns}/{name}/webhooks", api(a.v1CreateWebhook, true))
	mux.HandleFunc("POST /api/v1/repos/{ns}/{name}/webhooks/{id}/ping", api(a.apiPingWebhook, true))
	mux.HandleFunc("POST /api/v1/repos/import", api(a.v1ImportRepo, true))
	mux.HandleFunc("PUT /api/v1/workspaces/{slug}/members", api(a.apiSetGroupMember, true))
	mux.HandleFunc("GET /api/v1/runners/registration_token", api(a.v1RegistrationToken, true))
	mux.HandleFunc("PUT /api/v1/runners/{id}/projects", api(a.v1SetRunnerProjects, true))
}

func (a *App) v1UpdateMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	if _, err := a.apiUpdateMR(w, r, viewer); err != nil {
		return nil, err
	}
	return a.v1GetMR(w, r, viewer)
}

func (a *App) v1CreateWebhook(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.adminRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in webhooks.Input
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	id, err := webhooks.Create(r.Context(), a.db, repo.ID, in)
	if err != nil {
		return nil, err
	}
	return map[string]any{"id": id}, nil
}

func (a *App) v1ImportRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.importRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	return a.repoV1(r.Context(), repo), nil
}

func (a *App) v1RegistrationToken(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	nsID := viewer.NamespaceID
	token, err := a.pipelines.RegistrationToken(r.Context(), &nsID)
	if err != nil {
		return nil, err
	}
	return map[string]string{"token": token}, nil
}

// v1SetRunnerProjects takes repos by full name, because API v1 has no repo IDs.
func (a *App) v1SetRunnerProjects(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err := a.manageRunner(r, viewer, id); err != nil {
		return nil, err
	}
	var in struct {
		Scope string   `json:"scope"`
		Repos []string `json:"repos"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	allowed, err := a.pushableProjects(r.Context(), viewer)
	if err != nil {
		return nil, err
	}
	byName := map[string]int64{}
	for _, p := range allowed {
		byName[p.FullName] = p.ID
	}
	ids := []int64{}
	for _, name := range in.Repos {
		repoID, ok := byName[name]
		if !ok {
			return nil, httpx.BadRequest("You can only pick projects you can push to")
		}
		ids = append(ids, repoID)
	}
	return nil, a.setRunnerProjects(r.Context(), viewer, id, in.Scope, ids)
}
