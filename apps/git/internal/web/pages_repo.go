package web

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	"plaingit/internal/browse"
	"plaingit/internal/checks"
	"plaingit/internal/mergerequests"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
	"plaingit/internal/webhooks"
)

// RepoContext is the repo header: name, clone URLs, ref switcher. Every repo page carries it.
type RepoContext struct {
	repos.Repo
	Role          string   `json:"role"`
	DefaultBranch string   `json:"defaultBranch"`
	Empty         bool     `json:"empty"`
	Ref           string   `json:"ref"`
	CloneHTTP     string   `json:"cloneHttp"`
	CloneSSH      string   `json:"cloneSsh"`
	Branches      []string `json:"branches"`
	Tags          []string `json:"tags"`
	OpenMRs       int      `json:"openMrs"`
}

func (a *App) cloneURLs(r *repos.Repo) (string, string) {
	p := r.Namespace + "/" + r.Name + ".git"
	httpURL := strings.TrimRight(a.cfg.BaseURL, "/") + "/" + p
	host := a.cfg.SSHHost
	// SSH is off when no port is set. Clients then use the HTTPS URL.
	if a.cfg.SSHPort == 0 {
		return httpURL, ""
	}
	if a.cfg.SSHPort == 22 {
		return httpURL, fmt.Sprintf("git@%s:%s", host, p)
	}
	return httpURL, fmt.Sprintf("ssh://git@%s:%d/%s", host, a.cfg.SSHPort, p)
}

func (a *App) repoContext(r pageRequest, repo *repos.Repo, role repos.Role) (*RepoContext, error) {
	rc := &RepoContext{Repo: *repo, Role: role.String(), Branches: []string{}, Tags: []string{}}
	rc.CloneHTTP, rc.CloneSSH = a.cloneURLs(repo)
	rc.DefaultBranch = browse.DefaultBranch(r.ctx, repo.Dir)
	rc.Empty = browse.IsEmpty(r.ctx, repo.Dir)
	rc.Ref = rc.DefaultBranch
	rc.OpenMRs = mergerequests.CountOpen(r.ctx, a.db, repo.ID)
	if rc.Empty {
		return rc, nil
	}
	branches, err := browse.Branches(r.ctx, repo.Dir)
	if err != nil {
		return nil, err
	}
	for _, b := range branches {
		rc.Branches = append(rc.Branches, b.Name)
	}
	tags, err := browse.Tags(r.ctx, repo.Dir)
	if err != nil {
		return nil, err
	}
	for _, t := range tags {
		rc.Tags = append(rc.Tags, t.Name)
	}
	return rc, nil
}

func (a *App) repoPage(r pageRequest, ns, name string, rest []string) (*Page, error) {
	repo, role, err := repos.Find(r.ctx, a.db, a.cfg.DataDir, r.viewer, ns, name)
	if err != nil {
		return nil, err
	}
	rc, err := a.repoContext(r, repo, role)
	if err != nil {
		return nil, err
	}
	title := ns + "/" + name
	page := func(kind string, data any) (*Page, error) {
		return &Page{Kind: kind, Title: title, Repo: rc, Data: data}, nil
	}

	section := ""
	if len(rest) > 0 {
		section = rest[0]
	}
	if section == "settings" {
		if role < repos.RoleAdmin {
			return nil, httpx.NotFound()
		}
		collabs, err := repos.ListCollaborators(r.ctx, a.db, repo.ID)
		if err != nil {
			return nil, err
		}
		hooks, err := webhooks.List(r.ctx, a.db, repo.ID)
		if err != nil {
			return nil, err
		}
		return page("repoSettings", map[string]any{"collaborators": collabs, "webhooks": hooks, "webhookEvents": webhooks.Events})
	}
	if rc.Empty {
		return page("emptyRepo", nil)
	}

	switch section {
	case "merge_requests":
		return a.mrPages(r, rc, role, rest[1:], page)
	case "compare":
		return a.comparePage(r, rc, role, rest[1:], page)
	case "graph":
		return a.graphPage(r, rc, page)
	case "pipelines", "jobs":
		return a.pipelinePages(r, rc, role, section, rest[1:], page)
	case "":
		return a.treePage(r, rc, &browse.Resolved{Ref: rc.DefaultBranch, Commit: rc.DefaultBranch}, page)
	case "tree", "blob", "blame", "commits":
		res, err := browse.ResolveRefPath(r.ctx, repo.Dir, rest[1:])
		if err != nil {
			return nil, err
		}
		rc.Ref = res.Ref
		switch section {
		case "tree":
			return a.treePage(r, rc, res, page)
		case "blob":
			return a.blobPage(r, rc, res, page)
		case "blame":
			chunks, err := browse.Blame(r.ctx, repo.Dir, res.Commit, res.Path)
			if err != nil {
				return nil, err
			}
			return page("blame", map[string]any{"path": res.Path, "chunks": chunks})
		default:
			return a.commitsPage(r, rc, res, page)
		}
	case "commit":
		if len(rest) != 2 {
			return nil, httpx.NotFound()
		}
		c, err := browse.CommitBySHA(r.ctx, repo.Dir, rest[1])
		if err != nil {
			return nil, err
		}
		diff, err := browse.CommitDiff(r.ctx, repo.Dir, c.SHA)
		if err != nil {
			return nil, err
		}
		statuses, err := checks.ForCommit(r.ctx, a.db, repo.ID, c.SHA)
		if err != nil {
			return nil, err
		}
		return page("commit", map[string]any{"commit": c, "diff": diff, "checks": statuses, "checkState": checks.CombinedOf(statuses)})
	case "branches":
		b, err := browse.Branches(r.ctx, repo.Dir)
		if err != nil {
			return nil, err
		}
		return page("branches", map[string]any{"branches": b})
	case "tags":
		t, err := browse.Tags(r.ctx, repo.Dir)
		if err != nil {
			return nil, err
		}
		return page("tags", map[string]any{"tags": t})
	}
	return nil, httpx.NotFound()
}

type pageFn func(kind string, data any) (*Page, error)

func (a *App) treePage(r pageRequest, rc *RepoContext, res *browse.Resolved, page pageFn) (*Page, error) {
	// A file URL under /tree/ moves to /blob/, like GitHub does.
	if browse.PathKind(r.ctx, rc.Dir, res.Commit, res.Path) == "file" {
		return redirect(repoURL(rc, "blob", res.Ref, res.Path))
	}
	entries, err := browse.Tree(r.ctx, rc.Dir, res.Commit, res.Path)
	if err != nil {
		return nil, err
	}
	last, err := browse.LastCommit(r.ctx, rc.Dir, res.Commit, res.Path)
	if err != nil {
		return nil, err
	}
	data := map[string]any{
		"path":       res.Path,
		"entries":    entries,
		"lastCommit": last,
		"readme":     browse.FindReadme(r.ctx, rc.Dir, res.Commit, entries),
	}
	if res.Path == "" {
		data["commitCount"] = browse.CommitCount(r.ctx, rc.Dir, res.Commit)
		if rc.Role != "read" && !rc.IsMirror() {
			recent, err := a.recentBranches(r, rc)
			if err != nil {
				return nil, err
			}
			data["recentBranches"] = recent
		}
	}
	return page("tree", data)
}

// recentBranches finds branches with a commit from the last hour and no open MR, like GitHub's
// "had recent pushes" banner. The commit date stands in for the push time.
func (a *App) recentBranches(r pageRequest, rc *RepoContext) ([]browse.Ref, error) {
	branches, err := browse.Branches(r.ctx, rc.Dir)
	if err != nil {
		return nil, err
	}
	open, err := mergerequests.List(r.ctx, a.db, rc.ID, "open")
	if err != nil {
		return nil, err
	}
	hasMR := map[string]bool{}
	for _, m := range open {
		hasMR[m.SourceBranch] = true
	}
	cutoff := time.Now().Add(-time.Hour).Unix()
	out := []browse.Ref{}
	for _, b := range branches {
		if b.Name != rc.DefaultBranch && !hasMR[b.Name] && b.Date >= cutoff && len(out) < 3 {
			out = append(out, b)
		}
	}
	return out, nil
}

func (a *App) blobPage(r pageRequest, rc *RepoContext, res *browse.Resolved, page pageFn) (*Page, error) {
	if browse.PathKind(r.ctx, rc.Dir, res.Commit, res.Path) == "dir" {
		return redirect(repoURL(rc, "tree", res.Ref, res.Path))
	}
	blob, err := browse.ReadBlob(r.ctx, rc.Dir, res.Commit, res.Path)
	if err != nil {
		return nil, err
	}
	last, err := browse.LastCommit(r.ctx, rc.Dir, res.Commit, res.Path)
	if err != nil {
		return nil, err
	}
	return page("blob", map[string]any{"path": res.Path, "blob": blob, "lastCommit": last})
}

const commitsPerPage = 50

func (a *App) commitsPage(r pageRequest, rc *RepoContext, res *browse.Resolved, page pageFn) (*Page, error) {
	n, _ := strconv.Atoi(r.query.Get("page"))
	n = max(n, 1)
	commits, more, err := browse.Log(r.ctx, rc.Dir, res.Commit, res.Path, (n-1)*commitsPerPage, commitsPerPage)
	if err != nil {
		return nil, err
	}
	shas := make([]string, len(commits))
	for i, c := range commits {
		shas[i] = c.SHA
	}
	statuses, err := checks.Summaries(r.ctx, a.db, rc.ID, shas)
	if err != nil {
		return nil, err
	}
	return page("commits", map[string]any{"path": res.Path, "commits": commits, "page": n, "hasMore": more, "statuses": statuses})
}

func repoURL(rc *RepoContext, section, ref, path string) string {
	u := "/" + rc.Namespace + "/" + rc.Name + "/" + section + "/" + escapePath(ref)
	if path != "" {
		u += "/" + escapePath(path)
	}
	return u
}

func escapePath(p string) string {
	parts := strings.Split(p, "/")
	for i, s := range parts {
		parts[i] = url.PathEscape(s)
	}
	return strings.Join(parts, "/")
}
