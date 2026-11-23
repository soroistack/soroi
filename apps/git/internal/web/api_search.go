package web

import (
	"net/http"
	"strings"

	"plaingit/internal/browse"
	"plaingit/internal/platform/httpx"
)

func (a *App) routeSearchAPI(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/repos/{ns}/{name}/search", api(a.apiSearch, false))
}

// apiSearch finds lines of code at a ref, for the command palette. An empty ref means the default branch.
func (a *App) apiSearch(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	ref := r.URL.Query().Get("ref")
	if ref == "" {
		ref = browse.DefaultBranch(r.Context(), repo.Dir)
	}
	res, err := browse.ResolveRefPath(r.Context(), repo.Dir, strings.Split(ref, "/"))
	if err != nil {
		return nil, err
	}
	matches, err := browse.Grep(r.Context(), repo.Dir, res.Commit, r.URL.Query().Get("q"))
	if err != nil {
		return nil, err
	}
	return map[string]any{"matches": matches}, nil
}
