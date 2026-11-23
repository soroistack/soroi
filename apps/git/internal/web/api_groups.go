package web

import (
	"context"
	"net/http"
	"strconv"

	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

func (a *App) routeGroupAPI(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/workspaces", api(a.v1CreateWorkspace, true))
	mux.HandleFunc("PATCH /api/workspaces/{slug}", api(a.apiUpdateGroup, true))
	mux.HandleFunc("DELETE /api/workspaces/{slug}", api(a.apiDeleteGroup, true))
	mux.HandleFunc("PUT /api/workspaces/{slug}/members", api(a.apiSetGroupMember, true))
	mux.HandleFunc("DELETE /api/workspaces/{slug}/members/{user}", api(a.apiRemoveGroupMember, true))

	mux.HandleFunc("POST /api/runners/token", api(a.apiResetRunnerToken, true))
	mux.HandleFunc("DELETE /api/runners/{id}", api(a.apiDeleteRunner, true))
	mux.HandleFunc("PUT /api/runners/{id}/projects", api(a.apiSetRunnerProjects, true))
	mux.HandleFunc("POST /api/repos/{ns}/{name}/pipelines", api(a.v1RunPipeline, true))
	mux.HandleFunc("POST /api/repos/{ns}/{name}/pipelines/{id}/cancel", api(a.v1CancelPipeline, true))
	mux.HandleFunc("POST /api/repos/{ns}/{name}/pipelines/{id}/retry", api(a.v1RetryPipeline, true))
}

func (a *App) group(r *http.Request) (*repos.Namespace, error) {
	ns, err := repos.FindNamespace(r.Context(), a.db, r.PathValue("slug"))
	if err != nil {
		return nil, err
	}
	if ns.Kind != "org" {
		return nil, httpx.NotFound()
	}
	return ns, nil
}

func (a *App) apiUpdateGroup(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	ns, err := a.group(r)
	if err != nil {
		return nil, err
	}
	var in struct{ Name string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return nil, repos.UpdateGroup(r.Context(), a.db, viewer, ns, in.Name)
}

func (a *App) apiDeleteGroup(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	ns, err := a.group(r)
	if err != nil {
		return nil, err
	}
	return nil, repos.DeleteGroup(r.Context(), a.db, viewer, ns)
}

func (a *App) apiSetGroupMember(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	ns, err := a.group(r)
	if err != nil {
		return nil, err
	}
	var in struct{ Username, Role string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return nil, repos.SetGroupMember(r.Context(), a.db, viewer, ns, in.Username, in.Role)
}

func (a *App) apiRemoveGroupMember(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	ns, err := a.group(r)
	if err != nil {
		return nil, err
	}
	userID, _ := strconv.ParseInt(r.PathValue("user"), 10, 64)
	return nil, repos.RemoveGroupMember(r.Context(), a.db, viewer, ns, userID)
}

// manageRunner checks that the viewer may change a runner: its owner, or an admin.
func (a *App) manageRunner(r *http.Request, viewer *httpx.Viewer, id int64) error {
	owner, err := a.pipelines.RunnerOwner(r.Context(), id)
	if err != nil {
		return err
	}
	if viewer.IsAdmin || (owner != nil && *owner == viewer.UserID) {
		return nil
	}
	return httpx.NotFound()
}

// apiResetRunnerToken makes a new personal registration token for the viewer.
func (a *App) apiResetRunnerToken(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	nsID := viewer.NamespaceID
	token, err := a.pipelines.ResetRegistrationToken(r.Context(), &nsID)
	return map[string]string{"token": token}, err
}

func (a *App) apiDeleteRunner(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err := a.manageRunner(r, viewer, id); err != nil {
		return nil, err
	}
	return nil, a.pipelines.DeleteRunner(r.Context(), id)
}

// apiSetRunnerProjects sets which projects a runner builds. Only projects the viewer can push to are
// allowed, and only an admin can let a runner build every project on the instance.
func (a *App) apiSetRunnerProjects(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err := a.manageRunner(r, viewer, id); err != nil {
		return nil, err
	}
	var in struct {
		Scope   string  `json:"scope"`
		RepoIDs []int64 `json:"repoIds"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return nil, a.setRunnerProjects(r.Context(), viewer, id, in.Scope, in.RepoIDs)
}

func (a *App) setRunnerProjects(ctx context.Context, viewer *httpx.Viewer, id int64, scope string, repoIDs []int64) error {
	switch scope {
	case "all", "selected":
	case "instance":
		if !viewer.IsAdmin {
			return httpx.Forbidden()
		}
	default:
		return httpx.BadRequest("scope must be all, selected or instance")
	}
	allowed, err := a.pushableProjects(ctx, viewer)
	if err != nil {
		return err
	}
	ok := map[int64]bool{}
	for _, p := range allowed {
		ok[p.ID] = true
	}
	for _, repoID := range repoIDs {
		if !ok[repoID] {
			return httpx.BadRequest("You can only pick projects you can push to")
		}
	}
	return a.pipelines.SetProjects(ctx, id, scope, repoIDs)
}
