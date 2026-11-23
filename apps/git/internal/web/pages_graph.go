package web

import (
	"slices"
	"strconv"

	"plaingit/internal/browse"
	"plaingit/internal/platform/httpx"
)

const graphPerPage = 100

// graphPage shows the commit graph of all branches, or of one branch with ?branch=.
func (a *App) graphPage(r pageRequest, rc *RepoContext, page pageFn) (*Page, error) {
	n, _ := strconv.Atoi(r.query.Get("page"))
	n = max(n, 1)
	branch := r.query.Get("branch")
	if branch != "" && !slices.Contains(rc.Branches, branch) {
		return nil, httpx.NotFound()
	}
	g, err := browse.CommitGraph(r.ctx, rc.Dir, branch, rc.DefaultBranch, (n-1)*graphPerPage, graphPerPage)
	if err != nil {
		return nil, err
	}
	if branch != "" {
		rc.Ref = branch
	}
	return page("graph", map[string]any{
		"rows": g.Rows, "refs": g.Refs, "lanes": g.Lanes, "page": n, "hasMore": g.HasMore, "branch": branch,
	})
}
