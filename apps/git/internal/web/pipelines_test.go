package web_test

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"plaingit/internal/accounts"
	"plaingit/internal/pipelines"
	"plaingit/internal/web"
)

func init() { pipelines.PollWait = 300 * time.Millisecond }

const ciFile = `stages: [build, test]
variables:
  GREETING: hello
build:
  stage: build
  image: alpine:3.22
  script: echo build
test:
  stage: test
  script:
    - echo test
lint:
  stage: test
  script: [echo lint]
deploy-only-release:
  stage: test
  only: [release]
  script: echo never on main
`

// runner talks to the server like the pgit runner does.
type runner struct {
	e     *env
	token string
}

func (rn *runner) post(path, token, contentType string, body io.Reader) (*http.Response, []byte) {
	rn.e.t.Helper()
	req, _ := http.NewRequest("POST", rn.e.srv.URL+path, body)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", contentType)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		rn.e.t.Fatal(err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp, data
}

type assignment struct {
	ID        int64             `json:"id"`
	Token     string            `json:"token"`
	Name      string            `json:"name"`
	Stage     string            `json:"stage"`
	Image     string            `json:"image"`
	Script    []string          `json:"script"`
	Variables map[string]string `json:"variables"`
	SHA       string            `json:"sha"`
	Repo      struct{ FullName, CloneURL string }
}

func (rn *runner) request() *assignment {
	rn.e.t.Helper()
	resp, data := rn.post("/api/v1/runner/jobs/request", rn.token, "application/json", strings.NewReader(`{}`))
	if resp.StatusCode == http.StatusNoContent {
		return nil
	}
	if resp.StatusCode != 200 {
		rn.e.t.Fatalf("request job: %d %s", resp.StatusCode, data)
	}
	var a assignment
	json.Unmarshal(data, &a)
	return &a
}

func (rn *runner) log(a *assignment, text string) bool {
	resp, data := rn.post(fmt.Sprintf("/api/v1/runner/jobs/%d/log", a.ID), a.Token, "text/plain", strings.NewReader(text))
	if resp.StatusCode != 200 {
		rn.e.t.Fatalf("log: %d %s", resp.StatusCode, data)
	}
	var out struct{ Cancel bool }
	json.Unmarshal(data, &out)
	return out.Cancel
}

func (rn *runner) finish(a *assignment, state string) {
	resp, data := rn.post(fmt.Sprintf("/api/v1/runner/jobs/%d/finish", a.ID), a.Token, "application/json", strings.NewReader(`{"state":"`+state+`"}`))
	if resp.StatusCode != 200 {
		rn.e.t.Fatalf("finish: %d %s", resp.StatusCode, data)
	}
}

func newRunner(t *testing.T, e *env) *runner {
	// The admin reads the registration token from the runners settings page.
	data := e.page(e.alice, "/settings/runners")
	regToken := data["runners"].(map[string]any)["token"].(string)
	rn := &runner{e: e}
	resp, body := rn.post("/api/v1/runners/register", "", "application/json", strings.NewReader(`{"token":"wrong","name":"x"}`))
	if resp.StatusCode != 401 {
		t.Fatalf("register with a wrong token: %d", resp.StatusCode)
	}
	resp, body = rn.post("/api/v1/runners/register", "", "application/json", strings.NewReader(`{"token":"`+regToken+`","name":"build-1","labels":["docker"],"executor":"docker"}`))
	if resp.StatusCode != 201 {
		t.Fatalf("register: %d %s", resp.StatusCode, body)
	}
	var out struct{ Token string }
	json.Unmarshal(body, &out)
	rn.token = out.Token
	return rn
}

func TestPipelineFlow(t *testing.T) {
	e := newEnv(t, web.Config{})
	bobView := e.page(e.bob, "/settings/runners")["runners"].(map[string]any)
	if bobView["isAdmin"] != false || bobView["token"] == "" {
		t.Fatalf("bob's runners page: %v", bobView)
	}
	rn := newRunner(t, e)

	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, ".plaingit-ci.yml", ciFile, "add pipeline")
	e.git(dir, "push", "-q", e.remote(), "main")
	sha := e.git(dir, "rev-parse", "HEAD")

	list := e.page(e.alice, "/alice/app/pipelines")["pipelines"].([]any)
	if len(list) != 1 {
		t.Fatalf("%d pipelines after a push, want 1", len(list))
	}
	jobs := list[0].(map[string]any)["jobs"].([]any)
	if len(jobs) != 3 {
		t.Fatalf("%d jobs, want 3 (the release-only job must not run on main)", len(jobs))
	}

	build := rn.request()
	if build == nil || build.Name != "build" || build.Image != "alpine:3.22" || build.SHA != sha {
		t.Fatalf("first job: %+v", build)
	}
	if build.Variables["GREETING"] != "hello" || build.Variables["CI_COMMIT_BRANCH"] != "main" || build.Variables["CI_PROJECT_PATH"] != "alice/app" {
		t.Fatalf("job variables: %v", build.Variables)
	}
	if next := rn.request(); next != nil {
		t.Fatalf("got %s before the build stage finished", next.Name)
	}

	// The job token clones the repo read-only, the way the runner checks out code.
	clone := filepath.Join(e.work, "clone")
	cloneURL := strings.Replace(e.srv.URL, "http://", "http://ci-job:"+build.Token+"@", 1) + "/alice/app.git"
	e.git(e.work, "clone", "-q", cloneURL, clone)
	os.WriteFile(filepath.Join(clone, "x"), []byte("x"), 0o644)
	e.git(clone, "add", ".")
	e.git(clone, "commit", "-q", "-m", "x")
	cmd := exec.Command("git", "push", "-q", cloneURL, "HEAD:main")
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
	if out, err := cmd.CombinedOutput(); err == nil {
		t.Fatalf("a job token pushed: %s", out)
	}

	rn.log(build, "$ echo build\nbuild\n")
	rn.finish(build, "success")
	if resp, _ := rn.post(fmt.Sprintf("/api/v1/runner/jobs/%d/log", build.ID), build.Token, "text/plain", strings.NewReader("late")); resp.StatusCode != 401 {
		t.Fatalf("a finished job's token still works: %d", resp.StatusCode)
	}

	a1, a2 := rn.request(), rn.request()
	if a1 == nil || a2 == nil || a1.Stage != "test" || a2.Stage != "test" {
		t.Fatalf("test stage jobs: %+v %+v", a1, a2)
	}
	rn.finish(a1, "success")
	rn.log(a2, "boom\n")
	rn.finish(a2, "failed")

	p := e.page(e.alice, "/alice/app/pipelines/1")["pipeline"].(map[string]any)
	if p["state"] != "failed" {
		t.Fatalf("pipeline state %v, want failed", p["state"])
	}
	logResp, err := http.Get(fmt.Sprintf("%s/api/v1/repos/alice/app/jobs/%d/log?offset=6", e.srv.URL, build.ID))
	if err != nil {
		t.Fatal(err)
	}
	logBody, _ := io.ReadAll(logResp.Body)
	logResp.Body.Close()
	if logResp.StatusCode != 404 {
		t.Fatalf("anonymous log read of a private repo: %d", logResp.StatusCode)
	}
	_ = logBody
	s, out := e.do(e.alice, "GET", fmt.Sprintf("/api/page?path=/alice/app/jobs/%d", build.ID), nil, nil)
	if s != 200 || !strings.Contains(out["data"].(map[string]any)["log"].(string), "build") {
		t.Fatalf("job page: %d %v", s, out["data"])
	}
	statuses := e.page(e.alice, "/alice/app/commits/main")["statuses"].(map[string]any)
	if statuses[sha] != "failure" {
		t.Fatalf("commit status %v, want failure", statuses[sha])
	}

	// Retry makes a new pipeline. Cancel stops its waiting jobs.
	e.call(e.alice, "POST", "/api/repos/alice/app/pipelines/1/retry", map[string]any{}, 200)
	e.call(e.alice, "POST", "/api/repos/alice/app/pipelines/2/cancel", map[string]any{}, 200)
	if st := e.page(e.alice, "/alice/app/pipelines/2")["pipeline"].(map[string]any)["state"]; st != "canceled" {
		t.Fatalf("canceled pipeline state %v", st)
	}
	if j := rn.request(); j != nil {
		t.Fatalf("a canceled job was handed out: %s", j.Name)
	}
}

func TestBrokenPipelineFileFails(t *testing.T) {
	e := newEnv(t, web.Config{})
	dir := filepath.Join(e.work, "app")
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, ".plaingit-ci.yml", "test:\n  stage: nope\n  script: echo\n", "bad pipeline")
	e.git(dir, "push", "-q", e.remote(), "main")
	p := e.page(e.alice, "/alice/app/pipelines")["pipelines"].([]any)[0].(map[string]any)
	if p["state"] != "failed" || !strings.Contains(p["error"].(string), "stage") {
		t.Fatalf("broken pipeline: %v", p)
	}
}

func TestMCPAndGroups(t *testing.T) {
	e := newEnv(t, web.Config{})
	rpc := func(token, body string) (int, map[string]any) {
		req, _ := http.NewRequest("POST", e.srv.URL+"/mcp", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		var out map[string]any
		json.NewDecoder(resp.Body).Decode(&out)
		return resp.StatusCode, out
	}
	if s, _ := rpc("", `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}`); s != 401 {
		t.Fatalf("anonymous MCP: %d", s)
	}
	if _, out := rpc(e.aliceToken, `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}`); out["result"].(map[string]any)["serverInfo"] == nil {
		t.Fatalf("initialize: %v", out)
	}
	_, out := rpc(e.aliceToken, `{"jsonrpc":"2.0","id":2,"method":"tools/list"}`)
	if n := len(out["result"].(map[string]any)["tools"].([]any)); n < 10 {
		t.Fatalf("%d tools", n)
	}
	_, out = rpc(e.aliceToken, `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_repos","arguments":{}}}`)
	text := out["result"].(map[string]any)["content"].([]any)[0].(map[string]any)["text"].(string)
	if !strings.Contains(text, "alice/app") {
		t.Fatalf("list_repos: %s", text)
	}
	_, out = rpc(e.aliceToken, `{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_repo","arguments":{"repo":"nobody/none"}}}`)
	if out["result"].(map[string]any)["isError"] != true {
		t.Fatalf("missing repo is not an error: %v", out)
	}

	// Groups: bob creates sunly and adds alice as a member. carol is not in it and cannot manage it.
	accounts.CreateUser(context.Background(), e.conn, accounts.SignupInput{Username: "carol", Email: "carol@example.com", Password: "password3"})
	carol := e.login("carol", "password3")
	e.call(e.bob, "POST", "/api/workspaces", map[string]string{"slug": "sunly", "name": "Sunly"}, 200)
	e.call(e.bob, "POST", "/api/workspaces", map[string]string{"slug": "alice"}, 409)
	e.call(carol, "PUT", "/api/workspaces/sunly/members", map[string]string{"username": "carol", "role": "member"}, 403)
	e.call(carol, "POST", "/api/v1/repos", map[string]any{"namespace": "sunly", "name": "nope"}, 403)
	e.call(e.bob, "PUT", "/api/workspaces/sunly/members", map[string]string{"username": "carol", "role": "member"}, 200)
	e.call(e.bob, "PUT", "/api/workspaces/sunly/members", map[string]string{"username": "bob", "role": "member"}, 400)
	e.call(carol, "POST", "/api/v1/repos", map[string]any{"namespace": "sunly", "name": "api", "isPrivate": true}, 200)
	ns := e.page(carol, "/sunly?tab=members")
	if ns["role"] != "member" || len(ns["members"].([]any)) != 2 || ns["tab"] != "members" {
		t.Fatalf("group page for a member: %v", ns)
	}
	if e.page(carol, "/sunly?tab=settings")["tab"] != "repos" {
		t.Fatal("a member opened group settings")
	}
	e.call(e.bob, "DELETE", "/api/workspaces/sunly", nil, 400)
	if status, _ := e.do(carol, "GET", "/api/v1/workspaces", nil, nil); status != 200 {
		t.Fatalf("list groups: %d", status)
	}
}

// registerWith registers a runner with a given registration token.
func registerWith(t *testing.T, e *env, regToken, name string) *runner {
	rn := &runner{e: e}
	resp, body := rn.post("/api/v1/runners/register", "", "application/json", strings.NewReader(`{"token":"`+regToken+`","name":"`+name+`"}`))
	if resp.StatusCode != 201 {
		t.Fatalf("register %s: %d %s", name, resp.StatusCode, body)
	}
	var out struct{ Token string }
	json.Unmarshal(body, &out)
	rn.token = out.Token
	return rn
}

func pushPipeline(t *testing.T, e *env, user, token, repoPath, dirName string) {
	dir := filepath.Join(e.work, dirName)
	e.git(e.work, "init", "-q", "-b", "main", dir)
	e.commitFile(dir, ".plaingit-ci.yml", "only:\n  stage: build\n  script: echo\n", "pipeline")
	e.git(dir, "push", "-q", strings.Replace(e.srv.URL, "http://", "http://"+user+":"+token+"@", 1)+"/"+repoPath+".git", "main")
}

func TestRunnerProjects(t *testing.T) {
	e := newEnv(t, web.Config{})
	ctx := context.Background()
	carolUser, _ := accounts.CreateUser(ctx, e.conn, accounts.SignupInput{Username: "carol", Email: "carol@example.com", Password: "password3"})
	carol := e.login("carol", "password3")
	carolToken, _ := accounts.CreateToken(ctx, e.conn, carolUser.ID, "push")
	e.call(carol, "POST", "/api/workspaces", map[string]string{"slug": "team"}, 200)
	e.call(carol, "POST", "/api/v1/repos", map[string]any{"namespace": "team", "name": "svc", "isPrivate": true}, 200)
	e.call(carol, "POST", "/api/v1/repos", map[string]any{"name": "one", "isPrivate": true}, 200)

	view := e.page(carol, "/settings/runners")["runners"].(map[string]any)
	carolRunner := registerWith(t, e, view["token"].(string), "carol-1")

	// alice's job is not carol's to build.
	pushPipeline(t, e, "alice", e.aliceToken, "alice/app", "app")
	if j := carolRunner.request(); j != nil {
		t.Fatalf("carol's runner took a job of a project she cannot push to: %+v", j)
	}

	// With "selected", the runner builds only the picked projects.
	projects := e.page(carol, "/settings/runners")["runners"].(map[string]any)["projects"].([]any)
	var svcID, aliceAppID float64
	for _, p := range projects {
		if p.(map[string]any)["fullName"] == "team/svc" {
			svcID = p.(map[string]any)["id"].(float64)
		}
	}
	aliceAppID = 1
	if svcID == 0 || len(projects) != 2 {
		t.Fatalf("carol's pickable projects: %v", projects)
	}
	runnerID := fmt.Sprint(e.page(carol, "/settings/runners")["runners"].(map[string]any)["runners"].([]any)[0].(map[string]any)["id"])
	e.call(carol, "PUT", "/api/runners/"+runnerID+"/projects", map[string]any{"scope": "selected", "repoIds": []float64{svcID}}, 200)
	e.call(carol, "PUT", "/api/runners/"+runnerID+"/projects", map[string]any{"scope": "selected", "repoIds": []float64{aliceAppID}}, 400)
	e.call(carol, "PUT", "/api/runners/"+runnerID+"/projects", map[string]any{"scope": "instance"}, 403)
	e.call(e.bob, "DELETE", "/api/runners/"+runnerID, nil, 404)

	pushPipeline(t, e, "carol", carolToken, "carol/one", "one")
	if j := carolRunner.request(); j != nil {
		t.Fatalf("a runner limited to team/svc took %s", j.Repo.FullName)
	}
	pushPipeline(t, e, "carol", carolToken, "team/svc", "svc")
	resp, body := carolRunner.post("/api/v1/runner/jobs/request", carolRunner.token, "application/json", strings.NewReader(`{"concurrency":2}`))
	if resp.StatusCode != 200 || !strings.Contains(string(body), "team/svc") {
		t.Fatalf("selected project job: %d %s", resp.StatusCode, body)
	}
	usage := e.page(carol, "/settings/runners")["runners"].(map[string]any)["usage"].(map[string]any)
	if usage["slots"] != float64(2) || usage["slotsInUse"] != float64(1) || usage["percent"] != float64(50) {
		t.Fatalf("carol's usage: %v", usage)
	}

	// An admin runner set to "instance" builds anyone's project.
	alice := registerWith(t, e, e.page(e.alice, "/settings/runners")["runners"].(map[string]any)["token"].(string), "alice-1")
	aliceView := e.page(e.alice, "/settings/runners")["runners"].(map[string]any)["runners"].([]any)
	var aliceRunnerID string
	for _, r := range aliceView {
		if r.(map[string]any)["name"] == "alice-1" {
			aliceRunnerID = fmt.Sprint(r.(map[string]any)["id"])
		}
	}
	e.call(e.alice, "PUT", "/api/runners/"+aliceRunnerID+"/projects", map[string]any{"scope": "instance"}, 200)
	got := map[string]bool{}
	for j := alice.request(); j != nil; j = alice.request() {
		got[j.Repo.FullName] = true
	}
	if !got["alice/app"] || !got["carol/one"] {
		t.Fatalf("instance runner jobs: %v", got)
	}
}
