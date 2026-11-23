package integrations_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"plaingit/internal/accounts"
	"plaingit/internal/integrations"
	"plaingit/internal/platform/db"
)

// fakeAPI answers like GitHub (/user, /user/repos) and GitLab (/api/v4/user, /api/v4/projects).
func fakeAPI(t *testing.T) *httptest.Server {
	mux := http.NewServeMux()
	auth := func(w http.ResponseWriter, r *http.Request) bool {
		if r.Header.Get("Authorization") != "Bearer good" {
			w.WriteHeader(http.StatusUnauthorized)
			return false
		}
		return true
	}
	mux.HandleFunc("GET /user", func(w http.ResponseWriter, r *http.Request) {
		if auth(w, r) {
			json.NewEncoder(w).Encode(map[string]string{"login": "octo"})
		}
	})
	mux.HandleFunc("GET /user/repos", func(w http.ResponseWriter, r *http.Request) {
		if auth(w, r) {
			json.NewEncoder(w).Encode([]map[string]any{
				{"full_name": "acme/api", "clone_url": "https://github.com/acme/api.git", "private": true, "default_branch": "main"},
				{"full_name": "acme/web", "clone_url": "https://github.com/acme/web.git", "private": false, "default_branch": "main"},
			})
		}
	})
	mux.HandleFunc("GET /api/v4/user", func(w http.ResponseWriter, r *http.Request) {
		if auth(w, r) {
			json.NewEncoder(w).Encode(map[string]string{"username": "lab"})
		}
	})
	mux.HandleFunc("GET /api/v4/projects", func(w http.ResponseWriter, r *http.Request) {
		if auth(w, r) && r.URL.Query().Get("membership") == "true" {
			json.NewEncoder(w).Encode([]map[string]any{{"path_with_namespace": "group/svc", "http_url_to_repo": "x", "visibility": "private"}})
		}
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv
}

func TestConnectAndList(t *testing.T) {
	srv := fakeAPI(t)
	integrations.UseFakeServers(srv.URL)
	ctx := context.Background()
	dir := t.TempDir()
	os.MkdirAll(filepath.Join(dir, "repos"), 0o755)
	conn, err := db.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	u, _ := accounts.CreateUser(ctx, conn, accounts.SignupInput{Username: "kaarel", Email: "k@example.com", Password: "password1"})

	if _, err := integrations.Connect(ctx, conn, u.ID, "github", "", "bad"); err == nil {
		t.Fatal("a bad GitHub token was accepted")
	}
	gh, err := integrations.Connect(ctx, conn, u.ID, "github", "", "good")
	if err != nil || gh.Login != "octo" {
		t.Fatalf("github connect: %+v %v", gh, err)
	}
	repos, err := gh.Repos(ctx, "")
	if err != nil || len(repos) != 2 || !repos[0].Private {
		t.Fatalf("github repos: %+v %v", repos, err)
	}
	if repos, _ := gh.Repos(ctx, "WEB"); len(repos) != 1 || repos[0].FullName != "acme/web" {
		t.Fatalf("github filter: %+v", repos)
	}

	if _, err := integrations.Connect(ctx, conn, u.ID, "gitlab", "ftp://gitlab.example.com", "good"); err == nil {
		t.Fatal("a non-https GitLab address was accepted")
	}
	gl, err := integrations.Connect(ctx, conn, u.ID, "gitlab", srv.URL, "good")
	if err != nil || gl.Login != "lab" {
		t.Fatalf("gitlab connect: %+v %v", gl, err)
	}
	if repos, err := gl.Repos(ctx, "svc"); err != nil || len(repos) != 1 || repos[0].FullName != "group/svc" {
		t.Fatalf("gitlab repos: %+v %v", repos, err)
	}

	list, _ := integrations.List(ctx, conn, u.ID)
	if len(list) != 2 {
		t.Fatalf("%d integrations, want 2", len(list))
	}
	if b, _ := json.Marshal(list); strings.Contains(string(b), "good") {
		t.Fatal("the token is in the JSON sent to the browser")
	}
}
