package web

import (
	"net/http"
	"net/url"
	"strconv"

	"plaingit/internal/integrations"
	"plaingit/internal/platform/httpx"
)

func (a *App) routeAccountIntegrations(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/integrations", api(a.apiListIntegrations, true))
	mux.HandleFunc("POST /api/integrations", api(a.apiConnectIntegration, true))
	mux.HandleFunc("DELETE /api/integrations/{id}", api(a.apiDeleteIntegration, true))
	mux.HandleFunc("GET /api/integrations/{id}/repos", api(a.apiIntegrationRepos, true))
}

func (a *App) apiListIntegrations(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	return integrations.List(r.Context(), a.db, viewer.UserID)
}

func (a *App) apiConnectIntegration(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in struct{ Provider, BaseURL, Token string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return integrations.Connect(r.Context(), a.db, viewer.UserID, in.Provider, in.BaseURL, in.Token)
}

func integrationID(r *http.Request) int64 {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id
}

func (a *App) apiDeleteIntegration(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	return nil, integrations.Delete(r.Context(), a.db, viewer.UserID, integrationID(r))
}

func (a *App) apiIntegrationRepos(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	i, err := integrations.Get(r.Context(), a.db, viewer.UserID, integrationID(r))
	if err != nil {
		return nil, err
	}
	repos, err := i.Repos(r.Context(), r.URL.Query().Get("q"))
	if err != nil {
		return nil, err
	}
	return map[string]any{"repos": repos}, nil
}

// integrationToken returns the token of the viewer's integration for an import URL. The URL must be on
// the integration's own host, so the token is never sent to another server.
func (a *App) integrationToken(r *http.Request, viewer *httpx.Viewer, id int64, rawURL string) (string, error) {
	i, err := integrations.Get(r.Context(), a.db, viewer.UserID, id)
	if err != nil {
		return "", err
	}
	want, _ := url.Parse(i.BaseURL)
	got, err := url.Parse(rawURL)
	if err != nil || want == nil || got.Host != want.Host {
		return "", httpx.BadRequest("That repository is not on the connected account's server")
	}
	return i.Token(), nil
}
