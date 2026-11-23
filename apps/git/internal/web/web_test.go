package web_test

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"plaingit/internal/accounts"
	"plaingit/internal/platform/db"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
	"plaingit/internal/web"
	"plaingit/internal/webhooks"
)

type env struct {
	t          *testing.T
	conn       *sql.DB
	dataDir    string
	work       string
	srv        *httptest.Server
	aliceToken string
	bobToken   string
	alice, bob *http.Client
}

func newEnv(t *testing.T, cfg web.Config) *env {
	t.Helper()
	ctx := context.Background()
	e := &env{t: t, dataDir: t.TempDir(), work: t.TempDir()}
	os.MkdirAll(filepath.Join(e.dataDir, "repos"), 0o755)
	conn, err := db.Open(e.dataDir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	e.conn = conn
	alice, err := accounts.CreateUser(ctx, conn, accounts.SignupInput{Username: "alice", Email: "alice@example.com", Password: "password1"})
	if err != nil {
		t.Fatal(err)
	}
	bob, err := accounts.CreateUser(ctx, conn, accounts.SignupInput{Username: "bob", Email: "bob@example.com", Password: "password2"})
	if err != nil {
		t.Fatal(err)
	}
	e.aliceToken, _ = accounts.CreateToken(ctx, conn, alice.ID, "t")
	e.bobToken, _ = accounts.CreateToken(ctx, conn, bob.ID, "ci")
	repo, err := repos.Create(ctx, conn, e.dataDir, accounts.ViewerOf(alice), repos.CreateInput{Name: "app", IsPrivate: true})
	if err != nil {
		t.Fatal(err)
	}
	if err := repos.SetCollaborator(ctx, conn, repo, repos.RoleAdmin, "bob", "write"); err != nil {
		t.Fatal(err)
	}

	cfg.DataDir, cfg.InstanceName = e.dataDir, "test"
	if cfg.BaseURL == "" {
		cfg.BaseURL = "http://localhost"
	}
	e.srv = httptest.NewServer(web.NewHandler(conn, cfg))
	t.Cleanup(e.srv.Close)
	e.alice = e.login("alice", "password1")
	e.bob = e.login("bob", "password2")
	return e
}

func (e *env) login(user, pass string) *http.Client {
	jar, _ := cookiejar.New(nil)
	c := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	e.call(c, "POST", "/api/login", map[string]string{"login": user, "password": pass}, 200)
	return c
}

func (e *env) do(c *http.Client, method, path string, body any, header map[string]string) (int, map[string]any) {
	e.t.Helper()
	var rd io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, e.srv.URL+path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range header {
		req.Header.Set(k, v)
	}
	resp, err := c.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	defer resp.Body.Close()
	var out map[string]any
	json.NewDecoder(resp.Body).Decode(&out)
	return resp.StatusCode, out
}

func (e *env) call(c *http.Client, method, path string, body any, want int) map[string]any {
	e.t.Helper()
	status, out := e.do(c, method, path, body, nil)
	if status != want {
		e.t.Fatalf("%s %s: status %d, want %d: %v", method, path, status, want, out)
	}
	return out
}

// page returns the page data the frontend would get for a URL.
func (e *env) page(c *http.Client, path string) map[string]any {
	e.t.Helper()
	out := e.call(c, "GET", "/api/page?path="+url.QueryEscape(path), nil, 200)
	if out["kind"] == "error" {
		e.t.Fatalf("page %s: %v", path, out["data"])
	}
	return out["data"].(map[string]any)
}

func (e *env) git(dir string, args ...string) string {
	e.t.Helper()
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1",
		"GIT_AUTHOR_NAME=Test", "GIT_AUTHOR_EMAIL=t@example.com", "GIT_COMMITTER_NAME=Test", "GIT_COMMITTER_EMAIL=t@example.com")
	out, err := cmd.CombinedOutput()
	if err != nil {
		e.t.Fatalf("git %s: %v\n%s", strings.Join(args, " "), err, out)
	}
	return strings.TrimSpace(string(out))
}

func (e *env) remote() string {
	return strings.Replace(e.srv.URL, "http://", "http://alice:"+e.aliceToken+"@", 1) + "/alice/app.git"
}

func (e *env) commitFile(dir, name, content, msg string) {
	os.WriteFile(filepath.Join(dir, name), []byte(content), 0o644)
	e.git(dir, "add", ".")
	e.git(dir, "commit", "-q", "-m", msg)
}

type hookCall struct {
	event string
	sig   string
	body  map[string]any
	raw   []byte
}

type hookSink struct {
	mu    sync.Mutex
	calls []hookCall
}

func (h *hookSink) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	raw, _ := io.ReadAll(r.Body)
	var body map[string]any
	json.Unmarshal(raw, &body)
	h.mu.Lock()
	h.calls = append(h.calls, hookCall{r.Header.Get("X-PlainGit-Event"), r.Header.Get("X-Hub-Signature-256"), body, raw})
	h.mu.Unlock()
}

func (h *hookSink) find(event, key, value string) *hookCall {
	webhooks.Wait()
	h.mu.Lock()
	defer h.mu.Unlock()
	for i := range h.calls {
		c := h.calls[i]
		if c.event != event {
			continue
		}
		if key == "" || c.body[key] == value {
			return &c
		}
	}
	return nil
}

func TestMergeRequestFlow(t *testing.T) {
	e := newEnv(t, web.Config{})
	sink := &hookSink{}
	hookSrv := httptest.NewServer(sink)
	defer hookSrv.Close()
	e.call(e.alice, "POST", "/api/repos/alice/app/webhooks", map[string]any{"url": hookSrv.URL, "secret": "s3cret", "events": []string{"push", "merge_request"}}, 200)

	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, "README.md", "# app\n", "first")
	e.git(dir, "push", "-q", e.remote(), "main")

	push := sink.find("push", "ref", "refs/heads/main")
	if push == nil {
		t.Fatal("no push webhook for main")
	}
	mac := hmac.New(sha256.New, []byte("s3cret"))
	mac.Write(push.raw)
	if push.sig != "sha256="+hex.EncodeToString(mac.Sum(nil)) {
		t.Fatalf("bad webhook signature %q", push.sig)
	}
	if push.body["created"] != true || len(push.body["commits"].([]any)) != 1 {
		t.Fatalf("push payload: %v", push.body)
	}

	e.git(dir, "checkout", "-q", "-b", "feature")
	e.commitFile(dir, "README.md", "# app\nmore\n", "add a line")
	e.git(dir, "push", "-q", e.remote(), "feature")
	head := e.git(dir, "rev-parse", "HEAD")

	out := e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Add a line", "sourceBranch": "feature", "targetBranch": "main"}, 200)
	if out["url"] != "/alice/app/merge_requests/1" {
		t.Fatalf("MR url %v", out["url"])
	}
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Again", "sourceBranch": "feature", "targetBranch": "main"}, 409)
	if sink.find("merge_request", "action", "opened") == nil {
		t.Fatal("no opened webhook")
	}

	data := e.page(e.alice, "/alice/app/merge_requests/1/changes")
	files := data["diff"].(map[string]any)["files"].([]any)
	if len(files) != 1 || files[0].(map[string]any)["additions"].(float64) != 1 {
		t.Fatalf("MR diff: %v", files)
	}
	if data["mergeability"].(map[string]any)["state"] != "ok" {
		t.Fatalf("mergeability: %v", data["mergeability"])
	}

	e.call(e.alice, "PUT", "/api/repos/alice/app/merge_requests/1/approval", map[string]any{}, 400)
	e.call(e.bob, "PUT", "/api/repos/alice/app/merge_requests/1/approval", map[string]any{}, 200)
	e.call(e.bob, "POST", "/api/repos/alice/app/merge_requests/1/comments", map[string]any{"body": "Nice line", "path": "README.md", "side": "new", "line": 2}, 200)
	e.call(e.bob, "POST", "/api/repos/alice/app/merge_requests/1/comments", map[string]any{"body": "x", "path": "README.md", "line": 2}, 400)

	statusPath := "/api/v1/repos/alice/app/statuses/" + head
	anon := &http.Client{}
	if s, _ := e.do(anon, "POST", statusPath, map[string]string{"state": "success"}, nil); s != 401 {
		t.Fatalf("anonymous status report got %d", s)
	}
	bearer := map[string]string{"Authorization": "Bearer " + e.bobToken}
	if s, out := e.do(anon, "POST", statusPath, map[string]string{"state": "failure", "context": "ci/test"}, bearer); s != 200 {
		t.Fatalf("status report: %d %v", s, out)
	}
	if got := e.page(e.alice, "/alice/app/merge_requests/1")["checkState"]; got != "failure" {
		t.Fatalf("checkState %v, want failure", got)
	}
	e.do(anon, "POST", statusPath, map[string]string{"state": "success", "context": "ci/test", "target_url": "https://ci.example.com/1"}, bearer)
	data = e.page(e.alice, "/alice/app/merge_requests/1")
	if data["checkState"] != "success" || len(data["comments"].([]any)) != 1 || len(data["approvals"].([]any)) != 1 {
		t.Fatalf("MR page: checkState=%v comments=%v approvals=%v", data["checkState"], data["comments"], data["approvals"])
	}
	if st := e.page(e.alice, "/alice/app/commits/feature")["statuses"].(map[string]any)[head]; st != "success" {
		t.Fatalf("commit list status %v, want success", st)
	}

	e.call(e.bob, "POST", "/api/repos/alice/app/merge_requests/1/merge", map[string]bool{"deleteSource": true}, 200)
	data = e.page(e.alice, "/alice/app/merge_requests/1")
	if data["mergeRequest"].(map[string]any)["state"] != "merged" {
		t.Fatalf("MR state %v", data["mergeRequest"])
	}
	e.git(dir, "fetch", "-q", "--prune", e.remote(), "+refs/heads/*:refs/remotes/o/*")
	parents := strings.Fields(e.git(dir, "log", "-1", "--format=%P", "refs/remotes/o/main"))
	if len(parents) != 2 || parents[1] != head {
		t.Fatalf("main is not a merge of feature: parents %v", parents)
	}
	if branches := e.git(dir, "branch", "-r"); strings.Contains(branches, "o/feature") {
		t.Fatalf("feature branch was not deleted: %s", branches)
	}
	if sink.find("merge_request", "action", "merged") == nil {
		t.Fatal("no merged webhook")
	}
	// The merged MR keeps its diff after the source branch is gone.
	if files := e.page(e.alice, "/alice/app/merge_requests/1/changes")["diff"].(map[string]any)["files"].([]any); len(files) != 1 {
		t.Fatalf("merged MR diff has %d files", len(files))
	}
}

func TestMergeRequestMergedByPushAndConflicts(t *testing.T) {
	e := newEnv(t, web.Config{})
	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, "a.txt", "one\n", "first")
	e.git(dir, "push", "-q", e.remote(), "main")

	e.git(dir, "checkout", "-q", "-b", "fix")
	e.commitFile(dir, "b.txt", "b\n", "fix")
	e.git(dir, "push", "-q", e.remote(), "fix")
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Fix", "sourceBranch": "fix", "targetBranch": "main"}, 200)

	e.git(dir, "checkout", "-q", "main")
	e.git(dir, "merge", "-q", "--no-ff", "-m", "merge fix", "fix")
	e.git(dir, "push", "-q", e.remote(), "main")
	if st := e.page(e.alice, "/alice/app/merge_requests/1")["mergeRequest"].(map[string]any)["state"]; st != "merged" {
		t.Fatalf("MR merged on the command line has state %v", st)
	}

	e.git(dir, "checkout", "-q", "-b", "left")
	e.commitFile(dir, "a.txt", "left\n", "left")
	e.git(dir, "push", "-q", e.remote(), "left")
	e.git(dir, "checkout", "-q", "main")
	e.git(dir, "checkout", "-q", "-b", "right")
	e.commitFile(dir, "a.txt", "right\n", "right")
	e.git(dir, "push", "-q", e.remote(), "right")
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Left", "sourceBranch": "left", "targetBranch": "main"}, 200)
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Right", "sourceBranch": "right", "targetBranch": "main"}, 200)
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests/2/merge", map[string]bool{}, 200)

	m := e.page(e.alice, "/alice/app/merge_requests/3")["mergeability"].(map[string]any)
	if m["state"] != "conflict" || len(m["conflicts"].([]any)) != 1 {
		t.Fatalf("mergeability %v, want a conflict in a.txt", m)
	}
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests/3/merge", map[string]bool{}, 409)
	e.call(e.alice, "PATCH", "/api/repos/alice/app/merge_requests/3", map[string]string{"state": "closed"}, 200)
	if n := len(e.page(e.alice, "/alice/app/merge_requests?state=closed")["mergeRequests"].([]any)); n != 1 {
		t.Fatalf("%d closed MRs, want 1", n)
	}
}

func TestReadOnlyUsersCannotMerge(t *testing.T) {
	e := newEnv(t, web.Config{})
	ctx := context.Background()
	accounts.CreateUser(ctx, e.conn, accounts.SignupInput{Username: "carol", Email: "carol@example.com", Password: "password3"})
	repo, _, _ := repos.Find(ctx, e.conn, e.dataDir, &httpx.Viewer{IsAdmin: true}, "alice", "app")
	repos.SetCollaborator(ctx, e.conn, repo, repos.RoleAdmin, "carol", "read")
	carolClient := e.login("carol", "password3")

	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, "a.txt", "one\n", "first")
	e.git(dir, "push", "-q", e.remote(), "main")
	e.git(dir, "checkout", "-q", "-b", "x")
	e.commitFile(dir, "a.txt", "two\n", "two")
	e.git(dir, "push", "-q", e.remote(), "x")

	e.call(carolClient, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "X", "sourceBranch": "x", "targetBranch": "main"}, 403)
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "X", "sourceBranch": "x", "targetBranch": "main"}, 200)
	e.call(carolClient, "POST", "/api/repos/alice/app/merge_requests/1/merge", map[string]bool{}, 403)
	e.call(carolClient, "PUT", "/api/repos/alice/app/merge_requests/1/approval", map[string]any{}, 403)
	e.call(carolClient, "POST", "/api/repos/alice/app/merge_requests/1/comments", map[string]string{"body": "Looks good"}, 200)
	e.call(carolClient, "POST", "/api/repos/alice/app/webhooks", map[string]any{"url": "http://example.com", "events": []string{"push"}}, 403)
}

func TestLandingAndDownload(t *testing.T) {
	e := newEnv(t, web.Config{SourceURL: "https://example.com/plaingit.git"})
	anon := &http.Client{}
	_, out := e.do(anon, "GET", "/api/page?path=/", nil, nil)
	data, _ := out["data"].(map[string]any)
	if out["kind"] != "landing" || data["sourceUrl"] != "https://example.com/plaingit.git" || data["sshExample"] == "" {
		t.Fatalf("anonymous home page: %v", out)
	}
	resp, err := http.Get(e.srv.URL + "/download/plaingit")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != 200 || !strings.Contains(resp.Header.Get("Content-Disposition"), "plaingit-") || resp.ContentLength < 1000 {
		t.Fatalf("download: %d %q %d bytes", resp.StatusCode, resp.Header.Get("Content-Disposition"), resp.ContentLength)
	}
}

func TestThemeDefaultBranchAndMarkdown(t *testing.T) {
	e := newEnv(t, web.Config{})
	e.call(e.alice, "PUT", "/api/account/theme", map[string]string{"theme": "dark"}, 200)
	e.call(e.alice, "PUT", "/api/account/theme", map[string]string{"theme": "pink"}, 400)
	_, out := e.do(e.alice, "GET", "/api/page?path=/", nil, nil)
	if out["viewer"].(map[string]any)["theme"] != "dark" {
		t.Fatalf("viewer theme %v", out["viewer"])
	}

	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, "a.txt", "a\n", "first")
	e.git(dir, "push", "-q", e.remote(), "main")
	e.git(dir, "checkout", "-q", "-b", "dev")
	e.commitFile(dir, "b.txt", "b\n", "second")
	e.git(dir, "push", "-q", e.remote(), "dev")

	e.call(e.alice, "PATCH", "/api/repos/alice/app", map[string]string{"defaultBranch": "dev"}, 200)
	e.call(e.alice, "PATCH", "/api/repos/alice/app", map[string]string{"defaultBranch": "nope"}, 400)
	if got := e.page(e.alice, "/alice/app/settings"); got == nil {
		t.Fatal("no settings page")
	}
	_, out = e.do(e.alice, "GET", "/api/page?path=/alice/app", nil, nil)
	if out["repo"].(map[string]any)["defaultBranch"] != "dev" {
		t.Fatalf("default branch %v", out["repo"].(map[string]any)["defaultBranch"])
	}
	e.call(e.alice, "PATCH", "/api/repos/alice/app", map[string]string{"defaultBranch": "main"}, 200)

	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Dev", "sourceBranch": "dev", "targetBranch": "main", "description": "**bold**"}, 200)
	e.call(e.bob, "POST", "/api/repos/alice/app/merge_requests/1/comments", map[string]string{"body": "<script>x()</script> [a](javascript:alert(1)) `code`"}, 200)
	data := e.page(e.alice, "/alice/app/merge_requests/1")
	if !strings.Contains(data["descriptionHtml"].(string), "<strong>bold</strong>") {
		t.Fatalf("description html %q", data["descriptionHtml"])
	}
	html := data["comments"].([]any)[0].(map[string]any)["html"].(string)
	if strings.Contains(html, "<script>") || strings.Contains(html, `href="javascript:`) || !strings.Contains(html, "&lt;script&gt;x()") {
		t.Fatalf("comment html is not safe: %q", html)
	}
	if data["commitCount"].(float64) != 1 || data["fileCount"].(float64) != 1 {
		t.Fatalf("counts: %v commits, %v files", data["commitCount"], data["fileCount"])
	}
}

func TestSquashMerge(t *testing.T) {
	e := newEnv(t, web.Config{})
	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, "a.txt", "a\n", "first")
	e.git(dir, "push", "-q", e.remote(), "main")
	e.git(dir, "checkout", "-q", "-b", "feat")
	e.commitFile(dir, "b.txt", "b\n", "add b")
	e.commitFile(dir, "c.txt", "c\n", "add c")
	e.git(dir, "push", "-q", e.remote(), "feat")
	e.call(e.bob, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "Add b and c", "sourceBranch": "feat", "targetBranch": "main"}, 200)
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests/1/merge", map[string]bool{"squash": true, "deleteSource": true}, 200)

	e.git(dir, "fetch", "-q", e.remote(), "+refs/heads/main:refs/remotes/o/main")
	parents := strings.Fields(e.git(dir, "log", "-1", "--format=%P", "refs/remotes/o/main"))
	if len(parents) != 1 {
		t.Fatalf("squash commit has %d parents, want 1", len(parents))
	}
	msg := e.git(dir, "log", "-1", "--format=%an|%cn|%B", "refs/remotes/o/main")
	if !strings.HasPrefix(msg, "bob|alice|Add b and c (!1)") || !strings.Contains(msg, "* add b") || !strings.Contains(msg, "* add c") {
		t.Fatalf("squash commit: %q", msg)
	}
	if files := e.git(dir, "ls-tree", "--name-only", "refs/remotes/o/main"); files != "a.txt\nb.txt\nc.txt" {
		t.Fatalf("files on main: %q", files)
	}
	if st := e.page(e.alice, "/alice/app/merge_requests/1")["mergeRequest"].(map[string]any)["state"]; st != "merged" {
		t.Fatalf("MR state %v", st)
	}
}

func TestCompare(t *testing.T) {
	e := newEnv(t, web.Config{})
	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, "a.txt", "a\n", "first")
	e.git(dir, "checkout", "-q", "-b", "feature/x")
	e.commitFile(dir, "b.txt", "b\n", "add b")
	e.git(dir, "checkout", "-q", "main")
	e.commitFile(dir, "c.txt", "c\n", "add c on main")
	e.git(dir, "push", "-q", e.remote(), "main", "feature/x")

	three := e.page(e.alice, "/alice/app/compare/main...feature/x")
	if len(three["commits"].([]any)) != 1 || len(three["diff"].(map[string]any)["files"].([]any)) != 1 || three["canOpenMr"] != true {
		t.Fatalf("main...feature/x: %v commits, diff %v, canOpenMr %v", three["commits"], three["diff"], three["canOpenMr"])
	}
	// Two dots diff the commits directly, so main's own new file shows as removed.
	two := e.page(e.alice, "/alice/app/compare/main..feature/x")
	if n := len(two["diff"].(map[string]any)["files"].([]any)); n != 2 {
		t.Fatalf("main..feature/x changes %d files, want 2", n)
	}
	if bad := e.page(e.alice, "/alice/app/compare/main...nope"); bad["error"] == "" {
		t.Fatal("an unknown ref gave no error")
	}
	e.call(e.alice, "POST", "/api/repos/alice/app/merge_requests", map[string]string{"title": "X", "sourceBranch": "feature/x", "targetBranch": "main"}, 200)
	if e.page(e.alice, "/alice/app/compare/main...feature/x")["existingMr"] != float64(1) {
		t.Fatal("compare page does not link the open merge request")
	}
}

func TestWorkspaces(t *testing.T) {
	e := newEnv(t, web.Config{})
	ws := func(c *http.Client) []any {
		_, out := e.do(c, "GET", "/api/page?path=/", nil, nil)
		return out["viewer"].(map[string]any)["workspaces"].([]any)
	}
	first := ws(e.bob)[0].(map[string]any)
	if len(ws(e.bob)) != 1 || first["slug"] != "bob" || first["personal"] != true {
		t.Fatalf("bob's workspaces before: %v", ws(e.bob))
	}
	e.call(e.bob, "POST", "/api/workspaces", map[string]string{"slug": "sunly", "name": "Sunly"}, 200)
	list := ws(e.bob)
	if len(list) != 2 || list[1].(map[string]any)["slug"] != "sunly" {
		t.Fatalf("bob's workspaces after creating one: %v", list)
	}
	if p := e.page(e.bob, "/bob"); p["personal"] != true {
		t.Fatalf("personal workspace page: %v", p)
	}
	if p := e.page(e.alice, "/bob"); p["personal"] == true {
		t.Fatal("alice sees bob's page as her personal workspace")
	}
	if status, _ := e.do(e.bob, "GET", "/api/v1/workspaces", nil, nil); status != 200 {
		t.Fatalf("v1 workspaces: %d", status)
	}
}

func TestImportTokenStaysOnItsHost(t *testing.T) {
	e := newEnv(t, web.Config{})
	// A connected GitLab account on gitlab.example.com. Its token must never go to another host.
	e.conn.Exec(`INSERT INTO integrations (user_id, provider, base_url, login, token, created_at) VALUES (1, 'gitlab', 'https://gitlab.example.com', 'lab', 'secret', 0)`)
	_, out := e.do(e.alice, "POST", "/api/repos/import", map[string]any{"url": "https://evil.example.org/x/y.git", "integrationId": 1, "name": "y"}, nil)
	if out["error"] != "That repository is not on the connected account's server" {
		t.Fatalf("import to another host: %v", out)
	}
	if status, _ := e.do(e.bob, "POST", "/api/repos/import", map[string]any{"url": "https://gitlab.example.com/x/y.git", "integrationId": 1, "name": "y"}, nil); status != 404 {
		t.Fatalf("bob used alice's integration: %d", status)
	}
}
