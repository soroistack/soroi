package web

import (
	"context"
	"fmt"
	"net/http"
	"strconv"

	"plaingit/internal/mergerequests"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

func (a *App) routeMRAPI(mux *http.ServeMux) {
	base := "/api/repos/{ns}/{name}/merge_requests"
	mux.HandleFunc("POST "+base, api(a.apiCreateMR, true))
	mux.HandleFunc("PATCH "+base+"/{number}", api(a.apiUpdateMR, true))
	mux.HandleFunc("POST "+base+"/{number}/merge", api(a.apiMergeMR, true))
	mux.HandleFunc("POST "+base+"/{number}/comments", api(a.apiAddComment, true))
	mux.HandleFunc("DELETE "+base+"/{number}/comments/{id}", api(a.apiDeleteComment, true))
	mux.HandleFunc("PUT "+base+"/{number}/approval", api(a.apiApprove(true), true))
	mux.HandleFunc("DELETE "+base+"/{number}/approval", api(a.apiApprove(false), true))
}

func (a *App) findMR(r *http.Request, viewer *httpx.Viewer) (*repos.Repo, repos.Role, *mergerequests.MR, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, 0, nil, err
	}
	n, err := strconv.ParseInt(r.PathValue("number"), 10, 64)
	if err != nil {
		return nil, 0, nil, httpx.NotFound()
	}
	m, err := mergerequests.Get(r.Context(), a.db, repo.ID, n)
	return repo, role, m, err
}

func mrURL(repo *repos.Repo, number int64) string {
	return fmt.Sprintf("/%s/%s/merge_requests/%d", repo.Namespace, repo.Name, number)
}

func (a *App) apiCreateMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in mergerequests.CreateInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	m, err := mergerequests.Create(r.Context(), a.db, repo, role, viewer, in)
	if err != nil {
		return nil, err
	}
	a.events.MergeRequest(repo, viewer, m, "opened")
	return map[string]any{"url": mrURL(repo, m.Number), "number": m.Number}, nil
}

func (a *App) apiUpdateMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, m, err := a.findMR(r, viewer)
	if err != nil {
		return nil, err
	}
	var in mergerequests.UpdateInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	action, err := mergerequests.Update(r.Context(), a.db, repo, role, viewer, m, in)
	if err != nil {
		return nil, err
	}
	if action != "" {
		if fresh, err := mergerequests.Get(r.Context(), a.db, repo.ID, m.Number); err == nil {
			a.events.MergeRequest(repo, viewer, fresh, action)
		}
	}
	return nil, nil
}

func (a *App) apiMergeMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, m, err := a.findMR(r, viewer)
	if err != nil {
		return nil, err
	}
	var in mergerequests.MergeInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	changes, err := mergerequests.Merge(r.Context(), a.db, repo, role, viewer, m, in)
	if err != nil {
		return nil, err
	}
	// The merge changed branches like a push does, so other MRs and push webhooks follow.
	a.events.Push(context.Background(), repo, viewer, changes)
	if fresh, err := mergerequests.Get(r.Context(), a.db, repo.ID, m.Number); err == nil {
		a.events.MergeRequest(repo, viewer, fresh, "merged")
	}
	return nil, nil
}

func (a *App) apiAddComment(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	_, _, m, err := a.findMR(r, viewer)
	if err != nil {
		return nil, err
	}
	var in mergerequests.CommentInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return nil, mergerequests.AddComment(r.Context(), a.db, viewer, m, in)
}

func (a *App) apiDeleteComment(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	_, role, m, err := a.findMR(r, viewer)
	if err != nil {
		return nil, err
	}
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return nil, mergerequests.DeleteComment(r.Context(), a.db, viewer, role, m, id)
}

func (a *App) apiApprove(approve bool) handler {
	return func(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
		_, role, m, err := a.findMR(r, viewer)
		if err != nil {
			return nil, err
		}
		return nil, mergerequests.SetApproval(r.Context(), a.db, viewer, role, m, approve)
	}
}
