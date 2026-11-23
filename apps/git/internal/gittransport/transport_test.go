package gittransport_test

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"database/sql"
	"encoding/pem"
	"net"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"plaingit/internal/accounts"
	"plaingit/internal/gittransport"
	"plaingit/internal/platform/db"
	"plaingit/internal/repos"
	"plaingit/internal/web"

	gossh "golang.org/x/crypto/ssh"
)

type fixture struct {
	conn    *sql.DB
	dataDir string
	httpURL string
	sshPort string
	keyPath string
	token   string
	work    string
}

func setup(t *testing.T) *fixture {
	t.Helper()
	ctx := context.Background()
	f := &fixture{dataDir: t.TempDir(), work: t.TempDir()}
	os.MkdirAll(filepath.Join(f.dataDir, "repos"), 0o755)
	conn, err := db.Open(f.dataDir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	f.conn = conn

	alice, err := accounts.CreateUser(ctx, conn, accounts.SignupInput{Username: "alice", Email: "alice@example.com", Password: "password1"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := accounts.CreateUser(ctx, conn, accounts.SignupInput{Username: "bob", Email: "bob@example.com", Password: "password2"}); err != nil {
		t.Fatal(err)
	}
	f.token, _ = accounts.CreateToken(ctx, conn, alice.ID, "test")
	if _, err := repos.Create(ctx, conn, f.dataDir, accounts.ViewerOf(alice), repos.CreateInput{Name: "secret", IsPrivate: true}); err != nil {
		t.Fatal(err)
	}
	if _, err := repos.Create(ctx, conn, f.dataDir, accounts.ViewerOf(alice), repos.CreateInput{Name: "open", IsPrivate: false}); err != nil {
		t.Fatal(err)
	}

	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	block, _ := gossh.MarshalPrivateKey(priv, "")
	f.keyPath = filepath.Join(f.work, "id_ed25519")
	os.WriteFile(f.keyPath, pem.EncodeToMemory(block), 0o600)
	sshPub, _ := gossh.NewPublicKey(pub)
	if _, err := accounts.AddSSHKey(ctx, conn, alice.ID, "laptop", string(gossh.MarshalAuthorizedKey(sshPub))); err != nil {
		t.Fatal(err)
	}

	srv := httptest.NewServer(web.NewHandler(conn, web.Config{DataDir: f.dataDir, BaseURL: "http://localhost", InstanceName: "test"}))
	t.Cleanup(srv.Close)
	f.httpURL = srv.URL

	sshSrv, err := gittransport.NewSSHServer(gittransport.Deps{DB: conn, DataDir: f.dataDir}, "")
	if err != nil {
		t.Fatal(err)
	}
	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	go sshSrv.Serve(ln)
	t.Cleanup(func() { sshSrv.Close() })
	_, f.sshPort, _ = net.SplitHostPort(ln.Addr().String())
	return f
}

func (f *fixture) git(t *testing.T, dir string, args ...string) (string, error) {
	t.Helper()
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(),
		"GIT_TERMINAL_PROMPT=0", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1",
		"GIT_AUTHOR_NAME=Test", "GIT_AUTHOR_EMAIL=t@example.com", "GIT_COMMITTER_NAME=Test", "GIT_COMMITTER_EMAIL=t@example.com",
		"GIT_SSH_COMMAND=ssh -i "+f.keyPath+" -o IdentitiesOnly=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -p "+f.sshPort,
	)
	out, err := cmd.CombinedOutput()
	return string(out), err
}

func (f *fixture) mustGit(t *testing.T, dir string, args ...string) string {
	t.Helper()
	out, err := f.git(t, dir, args...)
	if err != nil {
		t.Fatalf("git %s: %v\n%s", strings.Join(args, " "), err, out)
	}
	return out
}

func (f *fixture) authURL(user, secret, path string) string {
	return strings.Replace(f.httpURL, "http://", "http://"+user+":"+secret+"@", 1) + path
}

func (f *fixture) makeCommit(t *testing.T, name string) string {
	dir := filepath.Join(f.work, name)
	f.mustGit(t, f.work, "init", "-q", "-b", "main", dir)
	os.WriteFile(filepath.Join(dir, "README.md"), []byte("# "+name+"\n"), 0o644)
	f.mustGit(t, dir, "add", ".")
	f.mustGit(t, dir, "commit", "-q", "-m", "first")
	return dir
}

func TestHTTPPushAndClone(t *testing.T) {
	f := setup(t)
	src := f.makeCommit(t, "src")
	f.mustGit(t, src, "push", f.authURL("alice", f.token, "/alice/secret.git"), "main")

	f.mustGit(t, f.work, "clone", "-q", f.authURL("alice", f.token, "/alice/secret"), "byToken")
	f.mustGit(t, f.work, "clone", "-q", f.authURL("alice", "password1", "/alice/secret.git"), "byPassword")
	if _, err := os.Stat(filepath.Join(f.work, "byToken", "README.md")); err != nil {
		t.Fatal("clone has no README")
	}

	if out, err := f.git(t, f.work, "clone", "-q", f.httpURL+"/alice/secret.git", "anon"); err == nil {
		t.Fatalf("anonymous clone of a private repo worked: %s", out)
	}
	if out, err := f.git(t, f.work, "clone", "-q", f.authURL("bob", "password2", "/alice/secret.git"), "bob"); err == nil {
		t.Fatalf("bob cloned a private repo he has no access to: %s", out)
	}
	if out, err := f.git(t, src, "push", f.authURL("alice", "pgt_wrong", "/alice/secret.git"), "main"); err == nil {
		t.Fatalf("push with a wrong token worked: %s", out)
	}
}

func TestPublicRepoAccess(t *testing.T) {
	f := setup(t)
	src := f.makeCommit(t, "src")
	f.mustGit(t, src, "push", f.authURL("alice", f.token, "/alice/open.git"), "main")
	f.mustGit(t, f.work, "clone", "-q", f.httpURL+"/alice/open.git", "anon")

	os.WriteFile(filepath.Join(src, "x.txt"), []byte("x"), 0o644)
	f.mustGit(t, src, "add", ".")
	f.mustGit(t, src, "commit", "-q", "-m", "second")
	if out, err := f.git(t, src, "push", f.authURL("bob", "password2", "/alice/open.git"), "main"); err == nil {
		t.Fatalf("bob pushed without write access: %s", out)
	}
}

func TestSSHPushAndClone(t *testing.T) {
	f := setup(t)
	src := f.makeCommit(t, "src")
	f.mustGit(t, src, "push", "git@127.0.0.1:alice/secret.git", "main")
	f.mustGit(t, f.work, "clone", "-q", "git@127.0.0.1:/alice/secret.git", "viaSSH")
	if _, err := os.Stat(filepath.Join(f.work, "viaSSH", "README.md")); err != nil {
		t.Fatal("SSH clone has no README")
	}
	if out, err := f.git(t, f.work, "clone", "-q", "git@127.0.0.1:alice/nope.git", "missing"); err == nil {
		t.Fatalf("clone of a missing repo worked: %s", out)
	}
}

func TestFirstPushWithoutMainSetsHEAD(t *testing.T) {
	f := setup(t)
	dir := filepath.Join(f.work, "m")
	f.mustGit(t, f.work, "init", "-q", "-b", "master", dir)
	os.WriteFile(filepath.Join(dir, "a"), []byte("a"), 0o644)
	f.mustGit(t, dir, "add", ".")
	f.mustGit(t, dir, "commit", "-q", "-m", "a")
	f.mustGit(t, dir, "push", f.authURL("alice", f.token, "/alice/secret.git"), "master")
	head, _ := os.ReadFile(filepath.Join(repos.DirFor(f.dataDir, 1), "HEAD"))
	if strings.TrimSpace(string(head)) != "ref: refs/heads/master" {
		t.Fatalf("HEAD is %q, want master", head)
	}
}
