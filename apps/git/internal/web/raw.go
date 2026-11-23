package web

import (
	"net/http"
	"strings"

	"plaingit/internal/browse"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// serveRaw handles /{ns}/{repo}/raw/{ref}/{path}. It returns false for any other path.
func (a *App) serveRaw(w http.ResponseWriter, r *http.Request) bool {
	segs := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(segs) < 4 || segs[2] != "raw" {
		return false
	}
	viewer := httpx.ViewerFrom(r.Context())
	repo, _, err := repos.Find(r.Context(), a.db, a.cfg.DataDir, viewer, segs[0], segs[1])
	if err != nil {
		http.NotFound(w, r)
		return true
	}
	res, err := browse.ResolveRefPath(r.Context(), repo.Dir, segs[3:])
	if err != nil || res.Path == "" {
		http.NotFound(w, r)
		return true
	}
	data, err := browse.RawBlob(r.Context(), repo.Dir, res.Commit, res.Path)
	if err != nil {
		http.NotFound(w, r)
		return true
	}
	// Repo files are untrusted. The sandbox stops an SVG or HTML file from running scripts on this origin.
	w.Header().Set("Content-Security-Policy", "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'")
	w.Header().Set("Content-Type", browse.ContentType(res.Path, data))
	w.Header().Set("Cache-Control", "private, max-age=60")
	w.Write(data)
	return true
}
