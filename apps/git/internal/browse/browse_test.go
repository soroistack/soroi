package browse_test

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"plaingit/internal/browse"
)

// makeRepo builds a bare repo with a branch that has a slash in its name.
func makeRepo(t *testing.T) string {
	t.Helper()
	work := t.TempDir()
	run := func(args ...string) string {
		cmd := exec.Command("git", args...)
		cmd.Dir = work
		cmd.Env = append(os.Environ(), "GIT_CONFIG_GLOBAL=/dev/null", "GIT_AUTHOR_NAME=Ann", "GIT_AUTHOR_EMAIL=a@x",
			"GIT_COMMITTER_NAME=Ann", "GIT_COMMITTER_EMAIL=a@x")
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("git %v: %v %s", args, err, out)
		}
		return strings.TrimSpace(string(out))
	}
	run("init", "-q", "-b", "main")
	os.MkdirAll(filepath.Join(work, "src"), 0o755)
	os.WriteFile(filepath.Join(work, "README.md"), []byte("# Hello\n\n<script>alert(1)</script>\n"), 0o644)
	os.WriteFile(filepath.Join(work, "src", "app.go"), []byte("package main\n\nfunc main() {}\n"), 0o644)
	run("add", ".")
	run("commit", "-q", "-m", "first")
	run("checkout", "-q", "-b", "feature/login")
	os.WriteFile(filepath.Join(work, "src", "app.go"), []byte("package main\n\nfunc main() {\n\tprintln(1)\n}\n"), 0o644)
	run("mv", "README.md", "README.markdown")
	run("commit", "-q", "-am", "second")
	bare := filepath.Join(t.TempDir(), "r.git")
	run("clone", "-q", "--bare", work, bare)
	return bare
}

func TestResolveRefWithSlash(t *testing.T) {
	dir := makeRepo(t)
	res, err := browse.ResolveRefPath(context.Background(), dir, []string{"feature", "login", "src", "app.go"})
	if err != nil {
		t.Fatal(err)
	}
	if res.Ref != "feature/login" || res.Path != "src/app.go" || len(res.Commit) != 40 {
		t.Fatalf("got %+v", res)
	}
	if _, err := browse.ResolveRefPath(context.Background(), dir, []string{"nope", "x"}); err == nil {
		t.Fatal("unknown ref resolved")
	}
}

func TestCommitDiff(t *testing.T) {
	dir := makeRepo(t)
	ctx := context.Background()
	res, _ := browse.ResolveRefPath(ctx, dir, []string{"feature", "login"})
	d, err := browse.CommitDiff(ctx, dir, res.Commit)
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Files) != 2 {
		t.Fatalf("want 2 files, got %+v", d.Files)
	}
	byPath := map[string]browse.FileDiff{}
	for _, f := range d.Files {
		byPath[f.NewPath] = f
	}
	if f := byPath["README.markdown"]; f.Status != "renamed" || f.OldPath != "README.md" {
		t.Fatalf("rename: %+v", f)
	}
	app := byPath["src/app.go"]
	if app.Status != "modified" || app.Additions != 3 || app.Deletions != 1 {
		t.Fatalf("app.go: %+v", app)
	}
	last := app.Hunks[0].Lines[len(app.Hunks[0].Lines)-1]
	if last.Kind != "+" || last.New != 5 || last.Text != "}" {
		t.Fatalf("last line: %+v", last)
	}

	root, _ := browse.ResolveRefPath(ctx, dir, []string{"main"})
	d, _ = browse.CommitDiff(ctx, dir, root.Commit)
	if len(d.Files) != 2 || d.Files[0].Status != "added" {
		t.Fatalf("root commit: %+v", d.Files)
	}
}

func TestBlameAndReadme(t *testing.T) {
	dir := makeRepo(t)
	ctx := context.Background()
	res, _ := browse.ResolveRefPath(ctx, dir, []string{"feature", "login"})
	chunks, err := browse.Blame(ctx, dir, res.Commit, "src/app.go")
	if err != nil {
		t.Fatal(err)
	}
	lines := 0
	for _, c := range chunks {
		lines += len(c.Lines)
	}
	if lines != 5 || len(chunks) != 2 {
		t.Fatalf("want 5 lines in 2 chunks, got %d in %d", lines, len(chunks))
	}

	main, _ := browse.ResolveRefPath(ctx, dir, []string{"main"})
	entries, _ := browse.Tree(ctx, dir, main.Commit, "")
	if entries[0].Kind != "dir" || entries[0].Name != "src" {
		t.Fatalf("dirs first: %+v", entries)
	}
	readme := browse.FindReadme(ctx, dir, main.Commit, entries)
	if readme == nil || !strings.Contains(readme.HTML, "<h1") || strings.Contains(readme.HTML, "<script>") {
		t.Fatalf("readme: %+v", readme)
	}
}

func TestRelativeRepoPath(t *testing.T) {
	dir := makeRepo(t)
	t.Chdir(filepath.Dir(dir))
	rel := filepath.Base(dir)
	if browse.IsEmpty(context.Background(), rel) {
		t.Fatal("repo with commits reads as empty through a relative path")
	}
	if browse.DefaultBranch(context.Background(), rel) != "feature/login" {
		t.Fatal("default branch not read through a relative path")
	}
}

func TestGrep(t *testing.T) {
	dir := makeRepo(t)
	ctx := context.Background()
	res, _ := browse.ResolveRefPath(ctx, dir, []string{"feature", "login"})
	got, err := browse.Grep(ctx, dir, res.Commit, "PRINTLN")
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Path != "src/app.go" || got[0].Line != 4 || got[0].Text != "\tprintln(1)" {
		t.Fatalf("got %+v", got)
	}
	none, err := browse.Grep(ctx, dir, res.Commit, "nothing like this")
	if err != nil || len(none) != 0 {
		t.Fatalf("no match: %+v %v", none, err)
	}
	// A query that looks like an option must be searched for, not parsed.
	opt, err := browse.Grep(ctx, dir, res.Commit, "--version")
	if err != nil || len(opt) != 0 {
		t.Fatalf("option query: %+v %v", opt, err)
	}
	dash, err := browse.Grep(ctx, dir, res.Commit, "-v")
	if err != nil || len(dash) != 0 {
		t.Fatalf("dash query: %+v %v", dash, err)
	}
}
