package repos

import (
	"context"
	"database/sql"
	"slices"
	"sort"
	"strings"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

// PushFunc reacts to changed refs: it updates merge requests and sends webhooks. A nil pusher means a mirror sync.
type PushFunc func(ctx context.Context, r *Repo, pusher *httpx.Viewer, changes []RefChange)

// ZeroSHA marks a ref that did not exist before or after a push, like git's own hooks do.
const ZeroSHA = "0000000000000000000000000000000000000000"

type RefChange struct {
	Ref    string `json:"ref"`
	Before string `json:"before"`
	After  string `json:"after"`
}

// SnapshotRefs maps every branch and tag to its commit.
func SnapshotRefs(ctx context.Context, dir string) map[string]string {
	out, err := gitcmd.Output(ctx, dir, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/", "refs/tags/")
	refs := map[string]string{}
	if err != nil {
		return refs
	}
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		if name, sha, ok := strings.Cut(line, " "); ok {
			refs[name] = sha
		}
	}
	return refs
}

func DiffRefs(before, after map[string]string) []RefChange {
	changes := []RefChange{}
	for ref, sha := range after {
		if old, ok := before[ref]; !ok {
			changes = append(changes, RefChange{ref, ZeroSHA, sha})
		} else if old != sha {
			changes = append(changes, RefChange{ref, old, sha})
		}
	}
	for ref, sha := range before {
		if _, ok := after[ref]; !ok {
			changes = append(changes, RefChange{ref, sha, ZeroSHA})
		}
	}
	sort.Slice(changes, func(i, j int) bool { return changes[i].Ref < changes[j].Ref })
	return changes
}

// AfterPush records the push time and returns the changed refs. It also points HEAD at a real branch
// when the first push has no "main".
func AfterPush(ctx context.Context, conn *sql.DB, r *Repo, before map[string]string) []RefChange {
	changes := DiffRefs(before, SnapshotRefs(ctx, r.Dir))
	if len(changes) == 0 {
		return changes
	}
	MarkPushed(ctx, conn, r.ID)
	FixHead(ctx, r.Dir)
	return changes
}

// FixHead points HEAD at an existing branch when it names a missing one. It prefers main, then master.
func FixHead(ctx context.Context, dir string) {
	head, err := gitcmd.Output(ctx, dir, "symbolic-ref", "HEAD")
	if err != nil {
		return
	}
	if _, err := gitcmd.Output(ctx, dir, "rev-parse", "--verify", "--quiet", strings.TrimSpace(string(head))); err == nil {
		return
	}
	out, err := gitcmd.Output(ctx, dir, "for-each-ref", "--format=%(refname)", "refs/heads/")
	if err != nil {
		return
	}
	branches := strings.Fields(string(out))
	if len(branches) == 0 {
		return
	}
	pick := branches[0]
	for _, want := range []string{"refs/heads/main", "refs/heads/master"} {
		if slices.Contains(branches, want) {
			pick = want
			break
		}
	}
	gitcmd.Output(ctx, dir, "symbolic-ref", "HEAD", pick)
}
