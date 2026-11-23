package web

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"plaingit/internal/accounts"
	"plaingit/internal/browse"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// handler wraps an API endpoint. A returned value is sent as JSON, an error as {"error": message}.
type handler func(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error)

func api(h handler, needLogin bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		viewer := httpx.ViewerFrom(r.Context())
		if needLogin && viewer == nil {
			httpx.WriteError(w, r, httpx.Unauthorized())
			return
		}
		out, err := h(w, r, viewer)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		if out == nil {
			out = map[string]bool{"ok": true}
		}
		httpx.WriteJSON(w, http.StatusOK, out)
	}
}

func (a *App) routeAPI(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/page", api(a.apiPage, false))
	mux.HandleFunc("POST /api/login", api(a.apiLogin, false))
	mux.HandleFunc("POST /api/signup", api(a.apiSignup, false))
	mux.HandleFunc("POST /api/logout", api(a.apiLogout, false))

	mux.HandleFunc("POST /api/repos", api(a.apiCreateRepo, true))
	mux.HandleFunc("PATCH /api/repos/{ns}/{name}", api(a.apiUpdateRepo, true))
	mux.HandleFunc("DELETE /api/repos/{ns}/{name}", api(a.apiDeleteRepo, true))
	mux.HandleFunc("PUT /api/repos/{ns}/{name}/collaborators", api(a.apiSetCollaborator, true))
	mux.HandleFunc("DELETE /api/repos/{ns}/{name}/collaborators/{user}", api(a.apiRemoveCollaborator, true))
	mux.HandleFunc("GET /api/repos/{ns}/{name}/files", api(a.apiFiles, false))

	mux.HandleFunc("PUT /api/account/theme", api(a.apiSetTheme, true))
	mux.HandleFunc("POST /api/keys", api(a.apiAddKey, true))
	mux.HandleFunc("DELETE /api/keys/{id}", api(a.apiDeleteKey, true))
	mux.HandleFunc("POST /api/tokens", api(a.apiCreateToken, true))
	mux.HandleFunc("DELETE /api/tokens/{id}", api(a.apiDeleteToken, true))

	mux.HandleFunc("GET /api/palette", api(a.apiPalette, false))
	a.routeMRAPI(mux)
	a.routeIntegrationAPI(mux)
	a.routeRunnerAPI(mux)
	a.routeAccountIntegrations(mux)
	a.routeGroupAPI(mux)
	a.routeV1(mux)
	a.routeSearchAPI(mux)
}

func (a *App) apiPage(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	return a.buildPage(r.Context(), viewer, r.URL.Query().Get("path")), nil
}

func (a *App) setSession(w http.ResponseWriter, r *http.Request, userID int64) error {
	token, expires, err := accounts.CreateSession(r.Context(), a.db, userID)
	if err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name: accounts.SessionCookie, Value: token, Path: "/", Expires: expires,
		HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: strings.HasPrefix(a.cfg.BaseURL, "https://"),
	})
	return nil
}

func (a *App) apiLogin(w http.ResponseWriter, r *http.Request, _ *httpx.Viewer) (any, error) {
	var in struct{ Login, Password string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	u, err := accounts.CheckPassword(r.Context(), a.db, in.Login, in.Password)
	if err != nil {
		return nil, err
	}
	return nil, a.setSession(w, r, u.ID)
}

func (a *App) apiSignup(w http.ResponseWriter, r *http.Request, _ *httpx.Viewer) (any, error) {
	var in accounts.SignupInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	allowed, err := accounts.SignupAllowed(r.Context(), a.db, a.cfg.OpenSignup)
	if err != nil {
		return nil, err
	}
	if !allowed {
		return nil, httpx.Forbidden()
	}
	u, err := accounts.CreateUser(r.Context(), a.db, in)
	if err != nil {
		return nil, err
	}
	return nil, a.setSession(w, r, u.ID)
}

func (a *App) apiLogout(w http.ResponseWriter, r *http.Request, _ *httpx.Viewer) (any, error) {
	if c, err := r.Cookie(accounts.SessionCookie); err == nil {
		accounts.DeleteSession(r.Context(), a.db, c.Value)
	}
	http.SetCookie(w, &http.Cookie{Name: accounts.SessionCookie, Value: "", Path: "/", Expires: time.Unix(0, 0), HttpOnly: true})
	return nil, nil
}

func (a *App) apiCreateRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in repos.CreateInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	repo, err := repos.Create(r.Context(), a.db, a.cfg.DataDir, viewer, in)
	if err != nil {
		return nil, err
	}
	return map[string]string{"url": "/" + repo.Namespace + "/" + repo.Name}, nil
}

func (a *App) findRepo(r *http.Request, viewer *httpx.Viewer) (*repos.Repo, repos.Role, error) {
	return repos.Find(r.Context(), a.db, a.cfg.DataDir, viewer, r.PathValue("ns"), r.PathValue("name"))
}

func (a *App) apiUpdateRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in repos.UpdateInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	if err := repos.Update(r.Context(), a.db, repo, role, in); err != nil {
		return nil, err
	}
	name := repo.Name
	if in.Name != nil {
		name = strings.TrimSpace(*in.Name)
	}
	return map[string]string{"url": "/" + repo.Namespace + "/" + name}, nil
}

func (a *App) apiDeleteRepo(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	return nil, repos.Delete(r.Context(), a.db, repo, role)
}

func (a *App) apiSetCollaborator(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	var in struct{ Username, Role string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return nil, repos.SetCollaborator(r.Context(), a.db, repo, role, in.Username, in.Role)
}

func (a *App) apiRemoveCollaborator(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, role, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	userID, _ := strconv.ParseInt(r.PathValue("user"), 10, 64)
	return nil, repos.RemoveCollaborator(r.Context(), a.db, repo, role, userID)
}

// apiFiles lists every file path at a ref, for the file search in the command palette.
func (a *App) apiFiles(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	repo, _, err := a.findRepo(r, viewer)
	if err != nil {
		return nil, err
	}
	res, err := browse.ResolveRefPath(r.Context(), repo.Dir, strings.Split(r.URL.Query().Get("ref"), "/"))
	if err != nil {
		return nil, err
	}
	files, err := browse.AllFiles(r.Context(), repo.Dir, res.Commit)
	if err != nil {
		return nil, err
	}
	return map[string]any{"files": files}, nil
}

func (a *App) apiSetTheme(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in struct{ Theme string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return nil, accounts.SetTheme(r.Context(), a.db, viewer.UserID, in.Theme)
}

func (a *App) apiAddKey(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in struct{ Name, PublicKey string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	return accounts.AddSSHKey(r.Context(), a.db, viewer.UserID, in.Name, in.PublicKey)
}

func (a *App) apiDeleteKey(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return nil, accounts.DeleteSSHKey(r.Context(), a.db, viewer.UserID, id)
}

func (a *App) apiCreateToken(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var in struct{ Name string }
	if err := httpx.DecodeJSON(r, &in); err != nil {
		return nil, err
	}
	token, err := accounts.CreateToken(r.Context(), a.db, viewer.UserID, in.Name)
	if err != nil {
		return nil, err
	}
	return map[string]string{"token": token}, nil
}

func (a *App) apiDeleteToken(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return nil, accounts.DeleteToken(r.Context(), a.db, viewer.UserID, id)
}

// apiPalette lists repos for the ⌘K palette: the viewer's own and shared ones, or public ones when logged out.
func (a *App) apiPalette(w http.ResponseWriter, r *http.Request, viewer *httpx.Viewer) (any, error) {
	var list []repos.Repo
	var err error
	if viewer == nil {
		list, err = repos.ListPublic(r.Context(), a.db, a.cfg.DataDir)
	} else {
		list, err = repos.ListForViewer(r.Context(), a.db, a.cfg.DataDir, viewer)
	}
	if err != nil {
		return nil, err
	}
	names := make([]string, len(list))
	for i, rp := range list {
		names[i] = rp.Namespace + "/" + rp.Name
	}
	return map[string]any{"repos": names}, nil
}
