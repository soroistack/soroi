package web

import (
	"strconv"

	"plaingit/internal/browse"
	"plaingit/internal/checks"
	"plaingit/internal/mergerequests"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

func (a *App) mrPages(r pageRequest, rc *RepoContext, role repos.Role, rest []string, page pageFn) (*Page, error) {
	if len(rest) == 0 {
		return a.mrListPage(r, rc, page)
	}
	if rest[0] == "new" && len(rest) == 1 {
		return a.newMRPage(r, rc, role, page)
	}
	number, err := strconv.ParseInt(rest[0], 10, 64)
	if err != nil || len(rest) > 2 {
		return nil, httpx.NotFound()
	}
	tab := "conversation"
	if len(rest) == 2 {
		tab = rest[1]
	}
	if tab != "conversation" && tab != "changes" && tab != "commits" {
		return nil, httpx.NotFound()
	}
	m, err := mergerequests.Get(r.ctx, a.db, rc.ID, number)
	if err != nil {
		return nil, err
	}
	return a.mrPage(r, rc, role, m, tab, page)
}

func (a *App) mrListPage(r pageRequest, rc *RepoContext, page pageFn) (*Page, error) {
	state := r.query.Get("state")
	if state == "" {
		state = "open"
	}
	if state != "open" && state != "merged" && state != "closed" && state != "all" {
		return nil, httpx.NotFound()
	}
	filter := state
	if state == "all" {
		filter = ""
	}
	list, err := mergerequests.List(r.ctx, a.db, rc.ID, filter)
	if err != nil {
		return nil, err
	}
	counts, err := mergerequests.CountByState(r.ctx, a.db, rc.ID)
	if err != nil {
		return nil, err
	}
	shas := make([]string, len(list))
	for i, m := range list {
		shas[i] = m.HeadSHA
	}
	statuses, err := checks.Summaries(r.ctx, a.db, rc.ID, shas)
	if err != nil {
		return nil, err
	}
	return page("mergeRequests", map[string]any{"state": state, "mergeRequests": list, "counts": counts, "statuses": statuses})
}

func (a *App) newMRPage(r pageRequest, rc *RepoContext, role repos.Role, page pageFn) (*Page, error) {
	if r.viewer == nil {
		return nil, httpx.Unauthorized()
	}
	if role < repos.RoleWrite {
		return nil, httpx.NotFound()
	}
	source, target := r.query.Get("source"), r.query.Get("target")
	if target == "" {
		target = rc.DefaultBranch
	}
	if source == "" {
		for _, b := range rc.Branches {
			if b != target {
				source = b
				break
			}
		}
	}
	data := map[string]any{"source": source, "target": target, "commits": []browse.Commit{}, "diff": nil}
	head := mergerequests.BranchSHA(r.ctx, rc.Dir, source)
	targetSHA := mergerequests.BranchSHA(r.ctx, rc.Dir, target)
	if head != "" && targetSHA != "" && source != target {
		base := mergerequests.MergeBase(r.ctx, rc.Dir, targetSHA, head)
		commits, err := browse.RangeLog(r.ctx, rc.Dir, targetSHA, head, 250)
		if err != nil {
			return nil, err
		}
		data["commits"] = commits
		if len(commits) > 0 && base != "" {
			diff, err := browse.RangeDiff(r.ctx, rc.Dir, base, head)
			if err != nil {
				return nil, err
			}
			data["diff"] = diff
		}
		open, err := mergerequests.List(r.ctx, a.db, rc.ID, "open")
		if err != nil {
			return nil, err
		}
		for _, m := range open {
			if m.SourceBranch == source && m.TargetBranch == target {
				data["existing"] = m.Number
			}
		}
	}
	return page("newMergeRequest", data)
}

// mrRange picks the commits to compare. An open MR follows its branches. A closed or merged one keeps the stored range.
func mrRange(r pageRequest, rc *RepoContext, m *mergerequests.MR) (base, head string) {
	if m.State == "open" {
		head = mergerequests.BranchSHA(r.ctx, rc.Dir, m.SourceBranch)
		target := mergerequests.BranchSHA(r.ctx, rc.Dir, m.TargetBranch)
		if head != "" && target != "" {
			return mergerequests.MergeBase(r.ctx, rc.Dir, target, head), head
		}
	}
	return m.BaseSHA, m.HeadSHA
}

func (a *App) mrPage(r pageRequest, rc *RepoContext, role repos.Role, m *mergerequests.MR, tab string, page pageFn) (*Page, error) {
	comments, err := mergerequests.ListComments(r.ctx, a.db, m.ID)
	if err != nil {
		return nil, err
	}
	for i := range comments {
		comments[i].HTML = browse.RenderComment(comments[i].Body)
	}
	approvals, err := mergerequests.ListApprovals(r.ctx, a.db, m.ID)
	if err != nil {
		return nil, err
	}
	base, head := mrRange(r, rc, m)
	statuses, err := checks.ForCommit(r.ctx, a.db, rc.ID, head)
	if err != nil {
		return nil, err
	}
	isAuthor := r.viewer != nil && m.AuthorID != nil && *m.AuthorID == r.viewer.UserID
	data := map[string]any{
		"tab":             tab,
		"mergeRequest":    m,
		"descriptionHtml": browse.RenderComment(m.Description),
		"commitCount":     browse.RangeCount(r.ctx, rc.Dir, base, head),
		"fileCount":       browse.RangeFileCount(r.ctx, rc.Dir, base, head),
		"comments":        comments,
		"approvals":       approvals,
		"checks":          statuses,
		"checkState":      checks.CombinedOf(statuses),
		"headSha":         head,
		"canWrite":        role >= repos.RoleWrite,
		"canEdit":         role >= repos.RoleWrite || isAuthor,
		"canMerge":        role >= repos.RoleWrite && !rc.IsMirror(),
		"canApprove":      role >= repos.RoleWrite && !isAuthor,
		"canComment":      r.viewer != nil,
	}
	if m.State == "open" {
		data["mergeability"] = mergerequests.CheckMerge(r.ctx, rc.Dir, m)
	}
	if base != "" && head != "" {
		switch tab {
		case "changes":
			diff, err := browse.RangeDiff(r.ctx, rc.Dir, base, head)
			if err != nil {
				return nil, err
			}
			data["diff"] = diff
		case "commits":
			commits, err := browse.RangeLog(r.ctx, rc.Dir, base, head, 250)
			if err != nil {
				return nil, err
			}
			shas := make([]string, len(commits))
			for i, c := range commits {
				shas[i] = c.SHA
			}
			sum, err := checks.Summaries(r.ctx, a.db, rc.ID, shas)
			if err != nil {
				return nil, err
			}
			data["commits"] = commits
			data["statuses"] = sum
		}
	}
	p, err := page("mergeRequest", data)
	if p != nil {
		p.Title = m.Title + " · !" + strconv.FormatInt(m.Number, 10)
	}
	return p, err
}
