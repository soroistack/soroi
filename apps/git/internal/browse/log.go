package browse

import (
	"context"
	"strconv"
	"strings"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

type Commit struct {
	SHA         string   `json:"sha"`
	Parents     []string `json:"parents"`
	AuthorName  string   `json:"authorName"`
	AuthorEmail string   `json:"authorEmail"`
	AuthorDate  int64    `json:"authorDate"`
	Subject     string   `json:"subject"`
	Body        string   `json:"body,omitempty"`
}

const logFormat = "--format=%H%x00%P%x00%an%x00%ae%x00%at%x00%s%x00%b%x1e"

func parseCommits(out []byte) []Commit {
	commits := []Commit{}
	for _, rec := range strings.Split(string(out), "\x1e") {
		rec = strings.TrimLeft(rec, "\n")
		f := strings.SplitN(rec, "\x00", 7)
		if len(f) < 7 {
			continue
		}
		date, _ := strconv.ParseInt(f[4], 10, 64)
		commits = append(commits, Commit{
			SHA: f[0], Parents: strings.Fields(f[1]), AuthorName: f[2], AuthorEmail: f[3],
			AuthorDate: date, Subject: f[5], Body: strings.TrimSpace(f[6]),
		})
	}
	return commits
}

// Log returns one page of history. It asks for one extra commit to know if a next page exists.
func Log(ctx context.Context, dir, commit, path string, skip, limit int) ([]Commit, bool, error) {
	args := []string{"log", logFormat, "--skip=" + strconv.Itoa(skip), "-n", strconv.Itoa(limit + 1), commit, "--"}
	if path != "" {
		args = append(args, path)
	}
	out, err := gitcmd.Output(ctx, dir, args...)
	if err != nil {
		return nil, false, err
	}
	commits := parseCommits(out)
	more := len(commits) > limit
	if more {
		commits = commits[:limit]
	}
	for i := range commits {
		commits[i].Body = ""
	}
	return commits, more, nil
}

func LastCommit(ctx context.Context, dir, commit, path string) (*Commit, error) {
	commits, _, err := Log(ctx, dir, commit, path, 0, 1)
	if err != nil || len(commits) == 0 {
		return nil, err
	}
	return &commits[0], nil
}

func CommitBySHA(ctx context.Context, dir, sha string) (*Commit, error) {
	if !shaPattern.MatchString(sha) {
		return nil, httpx.NotFound()
	}
	out, err := gitcmd.Output(ctx, dir, "log", logFormat, "-n", "1", "--end-of-options", sha+"^{commit}")
	if err != nil {
		return nil, httpx.NotFound()
	}
	commits := parseCommits(out)
	if len(commits) == 0 {
		return nil, httpx.NotFound()
	}
	return &commits[0], nil
}

func CommitCount(ctx context.Context, dir, commit string) int {
	out, err := gitcmd.Output(ctx, dir, "rev-list", "--count", commit)
	if err != nil {
		return 0
	}
	n, _ := strconv.Atoi(strings.TrimSpace(string(out)))
	return n
}

// RangeCount counts the commits in head that base does not have.
func RangeCount(ctx context.Context, dir, base, head string) int {
	if base == "" || head == "" {
		return 0
	}
	out, err := gitcmd.Output(ctx, dir, "rev-list", "--count", "--end-of-options", head, "^"+base)
	if err != nil {
		return 0
	}
	n, _ := strconv.Atoi(strings.TrimSpace(string(out)))
	return n
}

// RangeFileCount counts the files that differ between base and head.
func RangeFileCount(ctx context.Context, dir, base, head string) int {
	if base == "" || head == "" {
		return 0
	}
	out, err := gitcmd.Output(ctx, dir, "diff", "--name-only", "-z", "--end-of-options", base, head)
	if err != nil {
		return 0
	}
	return strings.Count(string(out), "\x00")
}

// RangeLog lists the commits in head that base does not have, oldest first, like a merge request's commits.
func RangeLog(ctx context.Context, dir, base, head string, limit int) ([]Commit, error) {
	out, err := gitcmd.Output(ctx, dir, "log", logFormat, "--reverse", "-n", strconv.Itoa(limit), "--end-of-options", head, "^"+base)
	if err != nil {
		return nil, err
	}
	commits := parseCommits(out)
	for i := range commits {
		commits[i].Body = ""
	}
	return commits, nil
}
