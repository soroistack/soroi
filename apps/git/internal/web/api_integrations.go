package web

import (
	"context"
	"net/http"
	"strconv"

	"plaingit/internal/checks"
	"plaingit/internal/mirrors"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
	"plaingit/internal/webhooks"
)

func (a *App) routeIntegrationAPI(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/repos/import", api(a.apiImportRepo, true))
	mux.HandleFunc("POST /api/repos/{ns}/{name}/mirror/sync", api(a.apiSyncMirror, true))
	mux.HandleFunc("DELETE /api/repos/{ns}/{name}/mirror", api(a.apiStopMirror, true))

	mux.HandleFunc("POST /api/repos/{ns}/{name}/webhooks", api(a.apiCreateWebhook, true))
	mux.HandleFunc("DELETE /api/repos/{ns}/{name}/webhooks/{id}", api(a.apiDeleteWebhook, true))
	mux.HandleFunc("POST /api/repos/{ns}/{name}/webhooks/{id}/ping", api(a.apiPingWebhook, true))

	// The Checks API is for CI. It takes an access token: Authorization: Bearer pgt_...
	mux.HandleFunc("POST /api/v1/repos/{ns}/{name}/statuses/{sha}", api(a.apiSetStatus, true))
	mux.HandleFunc("GET /api/v1/repos/{ns}/{name}/statuses/{sha}", api(a.apiListStatuses, false))
}

func (a *App) apiImportRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.importRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	return map[string]string{"url": "/" + repo.Namespace + "/" + repo.Name}, nil
}

func (a *App) importRepo(r *http.Request, viewer *httpx.Viewer) (*repos.Repo, error) {
	var in mirrors.ImportInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	if in.IntegrationID != 0 {
		token, err := a.integrationToken(r, viewer, in.IntegrationID, in.URL)
		if err != nil {
			return nil, err
		}
		in.Token = token
	}
	return mirrors.Import(r.Context(), a.db, a.cfg.DataDir, viewer, in)
}

func (a *App) adminRepo(r *http.Request, viewer *httpx.Viewer) (*repos.Repo, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	if role < repos.RoleAdmin {
		return nil, httpx.Forbidden()
	}
	return repo, nil
}

func (a *App) apiSyncMirror(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	if role < repos.RoleWrite {
		return nil, httpx.Forbidden()
	}
	changes, err := mirrors.Sync(r.Context(), a.db, repo)
	if err != nil {
		return nil, err
	}
	if len(changes) > 0 {
		a.events.Push(context.Background(), repo, nil, changes)
	}
	return map[string]int{"changed": len(changes)}, nil
}

func (a *App) apiStopMirror(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.adminRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	return nil, mirrors.StopMirroring(r.Context(), a.db, repo)
}

func (a *App) apiCreateWebhook(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.adminRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in webhooks.Input
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	_, err = webhooks.Create(r.Context(), a.db, repo.ID, in)
	return nil, err
}

func (a *App) apiDeleteWebhook(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.adminRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return nil, webhooks.Delete(r.Context(), a.db, repo.ID, id)
}

func (a *App) apiPingWebhook(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, err := a.adminRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return nil, webhooks.Ping(r.Context(), a.db, repo.ID, id, a.events.Ping(repo, viewer))
}

func (a *App) apiSetStatus(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	if role < repos.RoleWrite {
		return nil, httpx.Forbidden()
	}
	var in checks.Input
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return checks.Set(r.Context(), a.db, repo.ID, viewer.UserID, r.PathValue("sha"), in)
}

func (a *App) apiListStatuses(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	list, err := checks.ForCommit(r.Context(), a.db, repo.ID, r.PathValue("sha"))
	if err != nil {
		return nil, err
	}
	return map[string]any{"state": checks.CombinedOf(list), "statuses": list}, nil
}
