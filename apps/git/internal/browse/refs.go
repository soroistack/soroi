package browse

import (
	"context"
	"regexp"
	"strconv"
	"strings"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

type Ref struct {
	Name      string `json:"name"`
	SHA       string `json:"sha"`
	Subject   string `json:"subject"`
	Date      int64  `json:"date"`
	IsDefault bool   `json:"isDefault,omitempty"`
}

func DefaultBranch(ctx context.Context, dir string) string {
	out, err := gitcmd.Output(ctx, dir, "symbolic-ref", "--short", "HEAD")
	if err != nil {
		return "main"
	}
	return strings.TrimSpace(string(out))
}

func IsEmpty(ctx context.Context, dir string) bool {
	out, err := gitcmd.Output(ctx, dir, "for-each-ref", "--count=1", "--format=%(refname)")
	return err != nil || len(strings.TrimSpace(string(out))) == 0
}

// Branches returns branches with the newest commit first. Tags use the date of the tag, or of the commit for light tags.
func Branches(ctx context.Context, dir string) ([]Ref, error) {
	refs, err := forEachRef(ctx, dir, "refs/heads/", "%(refname:lstrip=2)%00%(objectname)%00%(committerdate:unix)%00%(subject)")
	if err != nil {
		return nil, err
	}
	def := DefaultBranch(ctx, dir)
	for i := range refs {
		refs[i].IsDefault = refs[i].Name == def
	}
	return refs, nil
}

func Tags(ctx context.Context, dir string) ([]Ref, error) {
	return forEachRef(ctx, dir, "refs/tags/", "%(refname:lstrip=2)%00%(if)%(*objectname)%(then)%(*objectname)%(else)%(objectname)%(end)%00%(creatordate:unix)%00%(subject)")
}

func forEachRef(ctx context.Context, dir, prefix, format string) ([]Ref, error) {
	out, err := gitcmd.Output(ctx, dir, "for-each-ref", "--sort=-creatordate", "--count=500", "--format="+format, prefix)
	if err != nil {
		return nil, err
	}
	refs := []Ref{}
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		f := strings.SplitN(line, "\x00", 4)
		if len(f) < 4 {
			continue
		}
		date, _ := strconv.ParseInt(f[2], 10, 64)
		refs = append(refs, Ref{Name: f[0], SHA: f[1], Date: date, Subject: f[3]})
	}
	return refs, nil
}

var shaPattern = regexp.MustCompile(`^[0-9a-f]{7,40}$`)

// Resolved is a ref and path from a URL like /tree/feature/login/src/app.go.
type Resolved struct {
	Ref    string `json:"ref"`
	Path   string `json:"path"`
	Commit string `json:"commit"`
}

// ResolveRefPath splits URL segments into a ref and a path. Branch names can contain slashes,
// so it tries the longest prefix that names a branch or tag. A commit sha also works as the ref.
func ResolveRefPath(ctx context.Context, dir string, segments []string) (*Resolved, error) {
	if len(segments) == 0 {
		return nil, httpx.NotFound()
	}
	names := map[string]bool{}
	out, err := gitcmd.Output(ctx, dir, "for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads/", "refs/tags/")
	if err != nil {
		return nil, err
	}
	for _, n := range strings.Fields(string(out)) {
		names[n] = true
	}
	ref := ""
	rest := []string{}
	for i := len(segments); i >= 1; i-- {
		candidate := strings.Join(segments[:i], "/")
		if names[candidate] {
			ref, rest = candidate, segments[i:]
			break
		}
	}
	if ref == "" && shaPattern.MatchString(segments[0]) {
		ref, rest = segments[0], segments[1:]
	}
	if ref == "" {
		return nil, httpx.NotFound()
	}
	commit, err := gitcmd.Output(ctx, dir, "rev-parse", "--verify", "--quiet", "--end-of-options", ref+"^{commit}")
	if err != nil {
		return nil, httpx.NotFound()
	}
	return &Resolved{Ref: ref, Path: strings.Join(rest, "/"), Commit: strings.TrimSpace(string(commit))}, nil
}
