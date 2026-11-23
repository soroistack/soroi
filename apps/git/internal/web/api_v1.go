package web

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"plaingit/internal/browse"
	"plaingit/internal/checks"
	"plaingit/internal/mergerequests"
	"plaingit/internal/pipelines"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// API v1 is the public API for the pgit CLI and MCP. docs/api-v1.md describes it.
func (a *App) routeV1(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/user", api(a.v1User, true))
	mux.HandleFunc("GET /api/v1/repos", api(a.v1ListRepos, true))
	mux.HandleFunc("POST /api/v1/repos", api(a.v1CreateRepo, true))
	mux.HandleFunc("GET /api/v1/repos/{ns}/{name}", api(a.v1GetRepo, false))
	mux.HandleFunc("GET /api/v1/repos/{ns}/{name}/contents/{path...}", a.v1Contents)

	mr := "/api/v1/repos/{ns}/{name}/merge_requests"
	mux.HandleFunc("GET "+mr, api(a.v1ListMRs, false))
	mux.HandleFunc("POST "+mr, api(a.v1CreateMR, true))
	mux.HandleFunc("GET "+mr+"/{number}", api(a.v1GetMR, false))
	mux.HandleFunc("POST "+mr+"/{number}/merge", api(a.v1MergeMR, true))
	mux.HandleFunc("POST "+mr+"/{number}/comments", api(a.v1CommentMR, true))

	pl := "/api/v1/repos/{ns}/{name}/pipelines"
	mux.HandleFunc("GET "+pl, api(a.v1ListPipelines, false))
	mux.HandleFunc("POST "+pl, api(a.v1RunPipeline, true))
	mux.HandleFunc("GET "+pl+"/{id}", api(a.v1GetPipeline, false))
	mux.HandleFunc("POST "+pl+"/{id}/cancel", api(a.v1CancelPipeline, true))
	mux.HandleFunc("POST "+pl+"/{id}/retry", api(a.v1RetryPipeline, true))
	mux.HandleFunc("GET /api/v1/repos/{ns}/{name}/jobs/{id}/log", a.v1JobLog)

	mux.HandleFunc("GET /api/v1/workspaces", api(a.v1ListWorkspaces, true))
	mux.HandleFunc("POST /api/v1/workspaces", api(a.v1CreateWorkspace, true))
	a.routeV1Manage(mux)
}

func (a *App) v1User(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	return map[string]any{"username": viewer.Username, "isAdmin": viewer.IsAdmin}, nil
}

type repoV1 struct {
	Namespace     string `json:"namespace"`
	Name          string `json:"name"`
	FullName      string `json:"fullName"`
	Description   string `json:"description"`
	IsPrivate     bool   `json:"isPrivate"`
	DefaultBranch string `json:"defaultBranch"`
	WebURL        string `json:"webUrl"`
	CloneHTTP     string `json:"cloneHttp"`
	CloneSSH      string `json:"cloneSsh"`
}

func (a *App) repoV1(ctx context.Context, rp *repos.Repo) repoV1 {
	httpURL, sshURL := a.cloneURLs(rp)
	return repoV1{
		Namespace: rp.Namespace, Name: rp.Name, FullName: rp.Namespace + "/" + rp.Name, Description: rp.Description,
		IsPrivate: rp.IsPrivate, DefaultBranch: browse.DefaultBranch(ctx, rp.Dir),
		WebURL: a.webURL(rp, ""), CloneHTTP: httpURL, CloneSSH: sshURL,
	}
}

func (a *App) webURL(rp *repos.Repo, rest string) string {
	return strings.TrimRight(a.cfg.BaseURL, "/") + "/" + rp.Namespace + "/" + rp.Name + rest
}

func (a *App) v1ListRepos(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	list, err := repos.ListForViewer(r.Context(), a.db, a.cfg.DataDir, viewer)
	if err != nil {
		return nil, err
	}
	out := make([]repoV1, len(list))
	for i := range list {
		out[i] = a.repoV1(r.Context(), &list[i])
	}
	return out, nil
}

func (a *App) v1CreateRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in repos.CreateInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	rp, err := repos.Create(r.Context(), a.db, a.cfg.DataDir, viewer, in)
	if err != nil {
		return nil, err
	}
	return a.repoV1(r.Context(), rp), nil
}

func (a *App) v1GetRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	return a.repoV1(r.Context(), rp), nil
}

// v1Contents returns one file as text. It is for tools that read code, like the MCP server.
func (a *App) v1Contents(w http.ResponseWriter, r *http.Request) {
	viewer := httpx.ViewerFrom(r.Context())
	rp, _, err := a.findRepo(r, viewer)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	ref := r.URL.Query().Get("ref")
	if ref == "" {
		ref = browse.DefaultBranch(r.Context(), rp.Dir)
	}
	res, err := browse.ResolveRefPath(r.Context(), rp.Dir, append(strings.Split(ref, "/"), strings.Split(r.PathValue("path"), "/")...))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	data, err := browse.RawBlob(r.Context(), rp.Dir, res.Commit, res.Path)
	if err != nil {
		httpx.WriteError(w, r, httpx.NotFound())
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Write(data)
}

type mrV1 struct {
	mergerequests.MR
	WebURL     string `json:"webUrl"`
	CheckState string `json:"checkState"`
	Mergeable  string `json:"mergeable,omitempty"`
	Comments   any    `json:"comments,omitempty"`
}

func (a *App) mrV1(ctx context.Context, rp *repos.Repo, m *mergerequests.MR, withMergeable bool) mrV1 {
	out := mrV1{MR: *m, WebURL: a.webURL(rp, fmt.Sprintf("/merge_requests/%d", m.Number))}
	if list, err := checks.ForCommit(ctx, a.db, rp.ID, m.HeadSHA); err == nil {
		out.CheckState = checks.CombinedOf(list)
	}
	if withMergeable && m.State == "open" {
		out.Mergeable = mergerequests.CheckMerge(ctx, rp.Dir, m).State
	}
	return out
}

func (a *App) v1ListMRs(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	state := r.URL.Query().Get("state")
	switch state {
	case "":
		state = "open"
	case "all":
		state = ""
	}
	list, err := mergerequests.List(r.Context(), a.db, rp.ID, state)
	if err != nil {
		return nil, err
	}
	out := make([]mrV1, len(list))
	for i := range list {
		out[i] = a.mrV1(r.Context(), rp, &list[i], false)
	}
	return out, nil
}

func (a *App) v1CreateMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in mergerequests.CreateInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	if in.TargetBranch == "" {
		in.TargetBranch = browse.DefaultBranch(r.Context(), rp.Dir)
	}
	m, err := mergerequests.Create(r.Context(), a.db, rp, role, viewer, in)
	if err != nil {
		return nil, err
	}
	a.events.MergeRequest(rp, viewer, m, "opened")
	return a.mrV1(r.Context(), rp, m, true), nil
}

func (a *App) v1GetMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, _, m, err := a.findMR(r, viewer)
	if err != nil {
		return nil, err
	}
	comments, err := mergerequests.ListComments(r.Context(), a.db, m.ID)
	if err != nil {
		return nil, err
	}
	out := a.mrV1(r.Context(), rp, m, true)
	out.Comments = comments
	return out, nil
}

func (a *App) v1MergeMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	if _, err := a.apiMergeMR(w, r, viewer); err != nil {
		return nil, err
	}
	return a.v1GetMR(w, r, viewer)
}

func (a *App) v1CommentMR(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	return a.apiAddComment(w, r, viewer)
}

type pipelineV1 struct {
	pipelines.Pipeline
	WebURL string `json:"webUrl"`
}

func (a *App) pipelineV1(rp *repos.Repo, p *pipelines.Pipeline) pipelineV1 {
	return pipelineV1{Pipeline: *p, WebURL: a.webURL(rp, fmt.Sprintf("/pipelines/%d", p.ID))}
}

func (a *App) v1ListPipelines(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	list, err := a.pipelines.List(r.Context(), rp.ID, r.URL.Query().Get("ref"))
	if err != nil {
		return nil, err
	}
	out := make([]pipelineV1, len(list))
	for i := range list {
		out[i] = a.pipelineV1(rp, &list[i])
	}
	return out, nil
}

func (a *App) writeRepo(r *http.Request, viewer *httpx.Viewer) (*repos.Repo, error) {
	rp, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	if role < repos.RoleWrite {
		return nil, httpx.Forbidden()
	}
	return rp, nil
}

func (a *App) v1RunPipeline(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, err := a.writeRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in struct{ Ref string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	if in.Ref == "" {
		in.Ref = browse.DefaultBranch(r.Context(), rp.Dir)
	}
	p, err := a.pipelines.RunForBranch(r.Context(), rp, viewer.UserID, strings.TrimPrefix(in.Ref, "refs/heads/"))
	if err != nil {
		return nil, err
	}
	return a.pipelineV1(rp, p), nil
}

func pipelineID(r *http.Request) int64 {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id
}

func (a *App) v1GetPipeline(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	p, err := a.pipelines.Get(r.Context(), rp.ID, pipelineID(r))
	if err != nil {
		return nil, err
	}
	return a.pipelineV1(rp, p), nil
}

func (a *App) v1CancelPipeline(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, err := a.writeRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	if err := a.pipelines.Cancel(r.Context(), rp, pipelineID(r)); err != nil {
		return nil, err
	}
	return a.v1GetPipeline(w, r, viewer)
}

func (a *App) v1RetryPipeline(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	rp, err := a.writeRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	p, err := a.pipelines.Retry(r.Context(), rp, viewer.UserID, pipelineID(r))
	if err != nil {
		return nil, err
	}
	return a.pipelineV1(rp, p), nil
}

// v1JobLog serves the log from ?offset=. X-Job-State lets a client follow the log until the job ends.
func (a *App) v1JobLog(w http.ResponseWriter, r *http.Request) {
	rp, _, err := a.findRepo(r, httpx.ViewerFrom(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	offset, _ := strconv.ParseInt(r.URL.Query().Get("offset"), 10, 64)
	data, state, err := a.pipelines.ReadLog(r.Context(), rp.ID, pipelineID(r), offset)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("X-Job-State", state)
	w.Header().Set("Cache-Control", "no-store")
	w.Write(data)
}

func (a *App) v1ListWorkspaces(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	return a.workspacesOf(r.Context(), viewer)
}

func (a *App) v1CreateWorkspace(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in repos.CreateGroupInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	g, err := repos.CreateGroup(r.Context(), a.db, viewer, in)
	if err != nil {
		return nil, err
	}
	return Workspace{Slug: g.Slug, Name: g.Name, Role: g.Role}, nil
}
