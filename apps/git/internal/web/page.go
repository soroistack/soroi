package web

import (
	"context"
	"net/http"
	"net/url"
	"strings"

	"plaingit/internal/platform/httpx"
)

// Page is everything the frontend needs to render one URL. The same value is inlined on a full load
// and returned as JSON on client navigation, so the first paint never waits for a fetch.
type Page struct {
	Kind     string       `json:"kind"`
	Title    string       `json:"title"`
	Status   int          `json:"status"`
	Redirect string       `json:"redirect,omitempty"`
	Viewer   *ViewerInfo  `json:"viewer"`
	Instance InstanceInfo `json:"instance"`
	Repo     *RepoContext `json:"repo,omitempty"`
	Data     any          `json:"data"`
}

type ViewerInfo struct {
	Username   string      `json:"username"`
	IsAdmin    bool        `json:"isAdmin"`
	Theme      string      `json:"theme"`
	Workspaces []Workspace `json:"workspaces"`
}

type InstanceInfo struct {
	Name string `json:"name"`
}

type pageRequest struct {
	ctx    context.Context
	viewer *httpx.Viewer
	path   string
	segs   []string
	query  url.Values
}

func redirect(to string) (*Page, error) {
	return &Page{Kind: "redirect", Status: http.StatusFound, Redirect: to}, nil
}

// buildPage maps a URL to its page. Unknown paths and access errors become an error page with the right status.
func (a *App) buildPage(ctx context.Context, viewer *httpx.Viewer, rawURL string) *Page {
	u, err := url.Parse(rawURL)
	if err != nil {
		u = &url.URL{Path: "/"}
	}
	segs := []string{}
	for _, s := range strings.Split(strings.Trim(u.Path, "/"), "/") {
		if s != "" {
			segs = append(segs, s)
		}
	}
	req := pageRequest{ctx: ctx, viewer: viewer, path: u.Path, segs: segs, query: u.Query()}
	page, err := a.route(req)
	if err != nil {
		status, msg := httpx.StatusOf(err)
		if status == http.StatusUnauthorized {
			page, _ = redirect("/login?next=" + url.QueryEscape(u.RequestURI()))
		} else {
			if status >= 500 {
				a.log.Error("page failed", "path", u.Path, "err", err)
			}
			page = &Page{Kind: "error", Title: msg, Status: status, Data: map[string]any{"status": status, "message": msg}}
		}
	}
	if page.Status == 0 {
		page.Status = http.StatusOK
	}
	if viewer != nil {
		page.Viewer = &ViewerInfo{Username: viewer.Username, IsAdmin: viewer.IsAdmin, Theme: viewer.Theme}
		// The workspace switcher in the top bar needs these on every page.
		if ws, err := a.workspacesOf(ctx, viewer); err == nil {
			page.Viewer.Workspaces = ws
		}
	}
	page.Instance = InstanceInfo{Name: a.cfg.InstanceName}
	return page
}

func (a *App) route(r pageRequest) (*Page, error) {
	s := r.segs
	if len(s) == 0 {
		return a.homePage(r)
	}
	switch s[0] {
	case "login":
		return a.loginPage(r)
	case "signup":
		return a.signupPage(r)
	case "new":
		if len(s) == 2 && s[1] == "workspace" {
			return a.newWorkspacePage(r)
		}
		return a.newRepoPage(r)
	case "settings":
		return a.settingsPage(r)
	}
	if len(s) == 1 {
		return a.namespacePage(r, s[0])
	}
	return a.repoPage(r, s[0], s[1], s[2:])
}
