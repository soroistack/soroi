package web

import (
	"strings"

	"plaingit/internal/accounts"
	"plaingit/internal/integrations"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

func (a *App) homePage(r pageRequest) (*Page, error) {
	if r.viewer == nil {
		n, err := accounts.CountUsers(r.ctx, a.db)
		if err != nil {
			return nil, err
		}
		// A fresh instance has nothing to show. Send the first visitor to create the admin account.
		if n == 0 {
			return redirect("/signup")
		}
		return a.landingPage(r)
	}
	list, err := repos.ListForViewer(r.ctx, a.db, a.cfg.DataDir, r.viewer)
	if err != nil {
		return nil, err
	}
	return &Page{Kind: "home", Title: "Repositories", Data: map[string]any{"repos": list}}, nil
}

// landingPage is the front page for visitors. It offers an account here or a copy to run yourself.
func (a *App) landingPage(r pageRequest) (*Page, error) {
	list, err := repos.ListPublic(r.ctx, a.db, a.cfg.DataDir)
	if err != nil {
		return nil, err
	}
	allowed, err := accounts.SignupAllowed(r.ctx, a.db, a.cfg.OpenSignup)
	if err != nil {
		return nil, err
	}
	httpURL, ssh := a.cloneURLs(&repos.Repo{Namespace: "you", Name: "project"})
	if ssh == "" {
		ssh = httpURL
	}
	return &Page{Kind: "landing", Data: map[string]any{
		"repos": list, "signupAllowed": allowed, "sshExample": ssh, "baseUrl": strings.TrimRight(a.cfg.BaseURL, "/"),
		"binary": binaryInfo(), "sourceUrl": a.cfg.SourceURL,
	}}, nil
}

func (a *App) loginPage(r pageRequest) (*Page, error) {
	if r.viewer != nil {
		return redirect("/")
	}
	allowed, err := accounts.SignupAllowed(r.ctx, a.db, a.cfg.OpenSignup)
	if err != nil {
		return nil, err
	}
	return &Page{Kind: "login", Title: "Log in", Data: map[string]any{
		"signupAllowed": allowed, "next": safeNext(r.query.Get("next")), "providers": a.providerList(), "error": oidcErrors[r.query.Get("error")],
	}}, nil
}

func (a *App) signupPage(r pageRequest) (*Page, error) {
	if r.viewer != nil {
		return redirect("/")
	}
	allowed, err := accounts.SignupAllowed(r.ctx, a.db, a.cfg.OpenSignup)
	if err != nil {
		return nil, err
	}
	n, _ := accounts.CountUsers(r.ctx, a.db)
	return &Page{Kind: "signup", Title: "Sign up", Data: map[string]any{"allowed": allowed, "firstUser": n == 0, "providers": a.providerList()}}, nil
}

func (a *App) newRepoPage(r pageRequest) (*Page, error) {
	if r.viewer == nil {
		return nil, httpx.Unauthorized()
	}
	ns, err := repos.CreatableNamespaces(r.ctx, a.db, r.viewer)
	if err != nil {
		return nil, err
	}
	// ?workspace= preselects a workspace, but only one the viewer may create repos in.
	selected := ns[0]
	for _, n := range ns {
		if n == r.query.Get("workspace") {
			selected = n
		}
	}
	connected, err := integrations.List(r.ctx, a.db, r.viewer.UserID)
	if err != nil {
		return nil, err
	}
	return &Page{Kind: "newRepo", Title: "New repository", Data: map[string]any{"namespaces": ns, "selected": selected, "integrations": connected}}, nil
}

func (a *App) settingsPage(r pageRequest) (*Page, error) {
	if r.viewer == nil {
		return nil, httpx.Unauthorized()
	}
	tab := "keys"
	if len(r.segs) > 1 {
		tab = r.segs[1]
	}
	data := map[string]any{"tab": tab}
	switch tab {
	case "keys":
		keys, err := accounts.ListSSHKeys(r.ctx, a.db, r.viewer.UserID)
		if err != nil {
			return nil, err
		}
		data["keys"] = keys
	case "tokens":
		tokens, err := accounts.ListTokens(r.ctx, a.db, r.viewer.UserID)
		if err != nil {
			return nil, err
		}
		data["tokens"] = tokens
	case "appearance":
		data["theme"] = r.viewer.Theme
	case "workspaces":
		ws, err := a.workspacesOf(r.ctx, r.viewer)
		if err != nil {
			return nil, err
		}
		data["workspaces"] = ws
	case "integrations":
		list, err := integrations.List(r.ctx, a.db, r.viewer.UserID)
		if err != nil {
			return nil, err
		}
		data["integrations"] = list
	case "cli":
		data["baseUrl"] = strings.TrimRight(a.cfg.BaseURL, "/")
		data["pgitAvailable"] = a.pgitAvailable()
		data["platform"] = platformName()
		data["sourceUrl"] = a.cfg.SourceURL
	case "runners":
		view, err := a.runnersView(r.ctx, r.viewer)
		if err != nil {
			return nil, err
		}
		data["runners"] = view
	case "account":
		u, err := accounts.UserByID(r.ctx, a.db, r.viewer.UserID)
		if err != nil {
			return nil, err
		}
		data["user"] = u
	default:
		return nil, httpx.NotFound()
	}
	return &Page{Kind: "settings", Title: "Settings", Data: data}, nil
}

func (a *App) namespacePage(r pageRequest, slug string) (*Page, error) {
	ns, err := repos.FindNamespace(r.ctx, a.db, slug)
	if err != nil {
		return nil, err
	}
	list, err := repos.ListInNamespace(r.ctx, a.db, a.cfg.DataDir, r.viewer, ns.ID)
	if err != nil {
		return nil, err
	}
	data := map[string]any{"namespace": ns, "repos": list, "tab": "repos"}
	// Your own account page is your personal workspace.
	if ns.Kind == "user" && r.viewer != nil && r.viewer.NamespaceID == ns.ID {
		data["role"] = "owner"
		data["personal"] = true
	}
	if ns.Kind == "org" {
		role := repos.GroupRole(r.ctx, a.db, r.viewer, ns.ID)
		data["role"] = role
		tab := r.query.Get("tab")
		if role != "" && (tab == "members" || (tab == "settings" && role == "owner")) {
			data["tab"] = tab
		}
		if role != "" {
			members, err := repos.ListGroupMembers(r.ctx, a.db, ns.ID)
			if err != nil {
				return nil, err
			}
			data["members"] = members
		}
	}
	return &Page{Kind: "namespace", Title: ns.Slug, Data: data}, nil
}

func (a *App) newWorkspacePage(r pageRequest) (*Page, error) {
	if r.viewer == nil {
		return nil, httpx.Unauthorized()
	}
	return &Page{Kind: "newWorkspace", Title: "New workspace", Data: nil}, nil
}

// safeNext allows only local paths, so a login link cannot send the user to another site.
func safeNext(next string) string {
	if len(next) > 1 && next[0] == '/' && next[1] != '/' && next[1] != '\\' {
		return next
	}
	return "/"
}
