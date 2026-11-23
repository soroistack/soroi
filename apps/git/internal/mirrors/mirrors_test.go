package mirrors_test

import (
	"context"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"plaingit/internal/accounts"
	"plaingit/internal/mirrors"
	"plaingit/internal/platform/db"
	"plaingit/internal/repos"
	"plaingit/internal/web"
)

func git(t *testing.T, dir string, args ...string) (string, error) {
	t.Helper()
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1", "GIT_SSL_NO_VERIFY=1",
		"GIT_AUTHOR_NAME=T", "GIT_AUTHOR_EMAIL=t@example.com", "GIT_COMMITTER_NAME=T", "GIT_COMMITTER_EMAIL=t@example.com")
	out, err := cmd.CombinedOutput()
	return strings.TrimSpace(string(out)), err
}

func mustGit(t *testing.T, dir string, args ...string) string {
	t.Helper()
	out, err := git(t, dir, args...)
	if err != nil {
		t.Fatalf("git %v: %v\n%s", args, err, out)
	}
	return out
}

func refs(t *testing.T, dir string) string {
	return mustGit(t, dir, "--git-dir", dir, "for-each-ref", "--format=%(refname) %(objectname)")
}

func TestImportAndMirror(t *testing.T) {
	mirrors.AllowInsecureTLS()
	ctx := context.Background()
	dataDir, work := t.TempDir(), t.TempDir()
	os.MkdirAll(filepath.Join(dataDir, "repos"), 0o755)
	conn, err := db.Open(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	alice, _ := accounts.CreateUser(ctx, conn, accounts.SignupInput{Username: "alice", Email: "a@example.com", Password: "password1"})
	viewer := accounts.ViewerOf(alice)
	token, _ := accounts.CreateToken(ctx, conn, alice.ID, "t")
	source, _ := repos.Create(ctx, conn, dataDir, viewer, repos.CreateInput{Name: "source"})
	repos.Create(ctx, conn, dataDir, viewer, repos.CreateInput{Name: "secret", IsPrivate: true})

	// The same instance plays the remote, served over TLS like GitHub.
	srv := httptest.NewTLSServer(web.NewHandler(conn, web.Config{DataDir: dataDir, BaseURL: "https://localhost", InstanceName: "t"}))
	defer srv.Close()
	push := strings.Replace(srv.URL, "https://", "https://alice:"+token+"@", 1)

	src := filepath.Join(work, "src")
	mustGit(t, work, "init", "-q", "-b", "trunk", src)
	os.WriteFile(filepath.Join(src, "a"), []byte("a"), 0o644)
	mustGit(t, src, "add", ".")
	mustGit(t, src, "commit", "-q", "-m", "a")
	mustGit(t, src, "tag", "v1")
	mustGit(t, src, "branch", "dev")
	mustGit(t, src, "push", "-q", push+"/alice/source.git", "trunk", "dev", "v1")
	mustGit(t, src, "push", "-q", push+"/alice/secret.git", "trunk")
	mustGit(t, src, "--git-dir", source.Dir, "symbolic-ref", "HEAD", "refs/heads/trunk")

	for _, bad := range []string{"file:///etc", "http://example.com/x.git", "https://-oProxyCommand=x/y", "/tmp/repo"} {
		if _, err := mirrors.Import(ctx, conn, dataDir, viewer, mirrors.ImportInput{URL: bad, CreateInput: repos.CreateInput{Name: "bad"}}); err == nil {
			t.Fatalf("import from %q worked", bad)
		}
	}

	if _, err := mirrors.Import(ctx, conn, dataDir, viewer, mirrors.ImportInput{URL: srv.URL + "/alice/source.git"}); err == nil {
		t.Fatal("import took the name of an existing repo")
	}
	m, err := mirrors.Import(ctx, conn, dataDir, viewer, mirrors.ImportInput{URL: srv.URL + "/alice/source.git", Mirror: true, CreateInput: repos.CreateInput{Name: "mirror"}})
	if err != nil {
		t.Fatal(err)
	}
	if refs(t, m.Dir) != refs(t, source.Dir) {
		t.Fatalf("mirror refs differ:\n%s\nvs\n%s", refs(t, m.Dir), refs(t, source.Dir))
	}
	if head := mustGit(t, m.Dir, "--git-dir", m.Dir, "symbolic-ref", "HEAD"); head != "refs/heads/trunk" {
		t.Fatalf("mirror HEAD %q, want the remote's trunk", head)
	}

	os.WriteFile(filepath.Join(src, "b"), []byte("b"), 0o644)
	mustGit(t, src, "add", ".")
	mustGit(t, src, "commit", "-q", "-m", "b")
	mustGit(t, src, "push", "-q", push+"/alice/source.git", "trunk")
	m, _, _ = repos.Find(ctx, conn, dataDir, viewer, "alice", m.Name)
	changes, err := mirrors.Sync(ctx, conn, m)
	if err != nil || len(changes) != 1 || changes[0].Ref != "refs/heads/trunk" {
		t.Fatalf("sync: %v %v", changes, err)
	}
	if out, err := git(t, src, "push", push+"/alice/"+m.Name+".git", "trunk:other"); err == nil || !strings.Contains(out, "mirror") {
		t.Fatalf("push to a mirror worked or gave no reason: %v %s", err, out)
	}

	if _, err := mirrors.Import(ctx, conn, dataDir, viewer, mirrors.ImportInput{URL: srv.URL + "/alice/secret.git", CreateInput: repos.CreateInput{Name: "nokey"}}); err == nil {
		t.Fatal("private import without a token worked")
	}
	if _, _, err := repos.Find(ctx, conn, dataDir, viewer, "alice", "nokey"); err == nil {
		t.Fatal("failed import left a repo behind")
	}
	cp, err := mirrors.Import(ctx, conn, dataDir, viewer, mirrors.ImportInput{URL: srv.URL + "/alice/secret.git", Token: token, CreateInput: repos.CreateInput{Name: "copy"}})
	if err != nil {
		t.Fatal(err)
	}
	if cp.IsMirror() {
		t.Fatal("a plain import became a mirror")
	}
	if cfg, _ := os.ReadFile(filepath.Join(cp.Dir, "config")); strings.Contains(string(cfg), token) {
		t.Fatal("the token was written to the repo config")
	}
}
