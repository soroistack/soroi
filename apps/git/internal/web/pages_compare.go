package web

import (
	"context"
	"strings"

	"plaingit/internal/browse"
	"plaingit/internal/mergerequests"
	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/repos"
)

// resolveCommit accepts a branch, tag or commit SHA. It returns "" when nothing matches.
func resolveCommit(ctx context.Context, dir, ref string) string {
	if ref == "" || strings.HasPrefix(ref, "-") {
		return ""
	}
	out, err := gitcmd.Output(ctx, dir, "rev-parse", "--verify", "--quiet", "--end-of-options", ref+"^{commit}")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

func isBranch(rc *RepoContext, name string) bool {
	for _, b := range rc.Branches {
		if b == name {
			return true
		}
	}
	return false
}

// comparePage shows what head changes compared to base. "a...b" diffs from the merge base, like a
// merge request. "a..b" diffs the two commits directly.
func (a *App) comparePage(r pageRequest, rc *RepoContext, role repos.Role, rest []string, page pageFn) (*Page, error) {
	spec := strings.Join(rest, "/")
	mode := "..."
	base, head, ok := strings.Cut(spec, "...")
	if !ok {
		if b, h, two := strings.Cut(spec, ".."); two {
			base, head, mode = b, h, ".."
		} else {
			base, head = rc.DefaultBranch, spec
		}
	}
	if base == "" {
		base = rc.DefaultBranch
	}
	data := map[string]any{"base": base, "head": head, "mode": mode, "commits": []browse.Commit{}, "diff": nil, "error": ""}
	if head == "" {
		return page("compare", data)
	}
	baseSHA, headSHA := resolveCommit(r.ctx, rc.Dir, base), resolveCommit(r.ctx, rc.Dir, head)
	switch {
	case baseSHA == "":
		data["error"] = "No branch, tag or commit named " + base
		return page("compare", data)
	case headSHA == "":
		data["error"] = "No branch, tag or commit named " + head
		return page("compare", data)
	}
	from := baseSHA
	if mode == "..." {
		from = mergerequests.MergeBase(r.ctx, rc.Dir, baseSHA, headSHA)
		if from == "" {
			data["error"] = "These two have no common history"
			return page("compare", data)
		}
	}
	commits, err := browse.RangeLog(r.ctx, rc.Dir, from, headSHA, 250)
	if err != nil {
		return nil, err
	}
	diff, err := browse.RangeDiff(r.ctx, rc.Dir, from, headSHA)
	if err != nil {
		return nil, err
	}
	data["commits"] = commits
	data["diff"] = diff
	data["baseSha"], data["headSha"] = baseSHA, headSHA
	canMR := role >= repos.RoleWrite && !rc.IsMirror() && isBranch(rc, base) && isBranch(rc, head) && base != head && len(commits) > 0
	data["canOpenMr"] = canMR
	if canMR {
		open, err := mergerequests.List(r.ctx, a.db, rc.ID, "open")
		if err != nil {
			return nil, err
		}
		for _, m := range open {
			if m.SourceBranch == head && m.TargetBranch == base {
				data["existingMr"] = m.Number
			}
		}
	}
	return page("compare", data)
}
