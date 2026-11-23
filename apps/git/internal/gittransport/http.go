package gittransport

import (
	"compress/gzip"
	"context"
	"database/sql"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"plaingit/internal/accounts"
	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

type Deps struct {
	DB      *sql.DB
	DataDir string
	// OnPush runs after a push changed refs. It may be nil.
	OnPush repos.PushFunc
	// JobRepo checks a CI job token and returns the job's repo. It may be nil.
	JobRepo func(ctx context.Context, token string) (int64, error)
}

// afterPush runs on a fresh context, because the client may hang up right after the push.
func (d Deps) afterPush(repo *repos.Repo, pusher *httpx.Viewer, before map[string]string) {
	ctx := context.Background()
	changes := repos.AfterPush(ctx, d.DB, repo, before)
	if len(changes) > 0 && d.OnPush != nil {
		d.OnPush(ctx, repo, pusher, changes)
	}
}

const mirrorPushMessage = "This repository is a mirror. Push to the source repository instead."

type gitRequest struct {
	namespace, repo, action string
}

// ParsePath detects smart HTTP paths like /alice/app.git/info/refs. The ".git" suffix is optional.
func ParsePath(path string) (gitRequest, bool) {
	for _, action := range []string{"/info/refs", "/git-upload-pack", "/git-receive-pack"} {
		if !strings.HasSuffix(path, action) {
			continue
		}
		parts := strings.Split(strings.Trim(strings.TrimSuffix(path, action), "/"), "/")
		if len(parts) != 2 {
			return gitRequest{}, false
		}
		return gitRequest{parts[0], strings.TrimSuffix(parts[1], ".git"), strings.TrimPrefix(action, "/")}, true
	}
	return gitRequest{}, false
}

func serviceAllowed(s string) bool {
	return s == "git-upload-pack" || s == "git-receive-pack"
}

func HTTPHandler(d Deps) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		req, ok := ParsePath(r.URL.Path)
		if !ok {
			http.NotFound(w, r)
			return
		}
		service := req.action
		if req.action == "info/refs" {
			service = r.URL.Query().Get("service")
		}
		if !serviceAllowed(service) {
			http.Error(w, "Only smart HTTP is supported", http.StatusForbidden)
			return
		}

		if _, pass, ok := r.BasicAuth(); ok && strings.HasPrefix(pass, "pgj_") {
			d.serveJobClone(w, r, req, service, pass)
			return
		}
		viewer, authErr := basicAuthViewer(r, d.DB)
		if authErr != nil {
			askForCredentials(w)
			return
		}
		repo, role, err := repos.Find(r.Context(), d.DB, d.DataDir, viewer, req.namespace, req.repo)
		if err != nil {
			status, _ := httpx.StatusOf(err)
			// Anonymous clients get 401, so git asks for credentials before it gives up on a private repo.
			if status == http.StatusNotFound && viewer == nil {
				askForCredentials(w)
				return
			}
			http.Error(w, "Repository not found", status)
			return
		}
		if service == "git-receive-pack" && role < repos.RoleWrite {
			if viewer == nil {
				askForCredentials(w)
				return
			}
			http.Error(w, "You do not have write access", http.StatusForbidden)
			return
		}
		if service == "git-receive-pack" && repo.IsMirror() {
			http.Error(w, mirrorPushMessage, http.StatusForbidden)
			return
		}

		if req.action == "info/refs" {
			advertise(w, r, repo.Dir, service)
			return
		}
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if service != "git-receive-pack" {
			rpc(w, r, repo.Dir, service)
			return
		}
		before := repos.SnapshotRefs(r.Context(), repo.Dir)
		rpc(w, r, repo.Dir, service)
		d.afterPush(repo, viewer, before)
	}
}

// serveJobClone lets a running CI job clone its own repo with the job token. It can only read, and
// only that repo.
func (d Deps) serveJobClone(w http.ResponseWriter, r *http.Request, req gitRequest, service, token string) {
	if d.JobRepo == nil {
		askForCredentials(w)
		return
	}
	repoID, err := d.JobRepo(r.Context(), token)
	if err != nil {
		askForCredentials(w)
		return
	}
	if service != "git-upload-pack" {
		http.Error(w, "A job token can only read", http.StatusForbidden)
		return
	}
	repo, _, err := repos.Find(r.Context(), d.DB, d.DataDir, &httpx.Viewer{IsAdmin: true}, req.namespace, req.repo)
	if err != nil || repo.ID != repoID {
		http.Error(w, "Repository not found", http.StatusNotFound)
		return
	}
	if req.action == "info/refs" {
		advertise(w, r, repo.Dir, service)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	rpc(w, r, repo.Dir, service)
}

func basicAuthViewer(r *http.Request, conn *sql.DB) (*httpx.Viewer, error) {
	user, pass, ok := r.BasicAuth()
	if !ok {
		return nil, nil
	}
	u, err := accounts.UserByBasicAuth(r.Context(), conn, user, pass)
	if err != nil {
		return nil, err
	}
	return accounts.ViewerOf(u), nil
}

func askForCredentials(w http.ResponseWriter) {
	w.Header().Set("WWW-Authenticate", `Basic realm="PlainGit"`)
	http.Error(w, "Authentication required", http.StatusUnauthorized)
}

func protocolEnv(r *http.Request) []string {
	if p := r.Header.Get("Git-Protocol"); p != "" {
		return []string{"GIT_PROTOCOL=" + p}
	}
	return nil
}

func advertise(w http.ResponseWriter, r *http.Request, dir, service string) {
	cmd := gitcmd.Command(r.Context(), dir, strings.TrimPrefix(service, "git-"), "--stateless-rpc", "--advertise-refs", ".")
	cmd.Env = append(cmd.Env, protocolEnv(r)...)
	out, err := cmd.Output()
	if err != nil {
		slog.Error("advertise refs", "err", err, "dir", dir)
		http.Error(w, "Git error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/x-"+service+"-advertisement")
	w.Header().Set("Cache-Control", "no-cache")
	// Protocol v2 starts with the capability list. Only v0 and v1 expect the service line first.
	if !strings.Contains(r.Header.Get("Git-Protocol"), "version=2") {
		line := fmt.Sprintf("# service=%s\n", service)
		fmt.Fprintf(w, "%04x%s0000", len(line)+4, line)
	}
	w.Write(out)
}

func rpc(w http.ResponseWriter, r *http.Request, dir, service string) {
	if r.Header.Get("Content-Type") != "application/x-"+service+"-request" {
		http.Error(w, "Wrong content type", http.StatusBadRequest)
		return
	}
	var body io.Reader = r.Body
	if r.Header.Get("Content-Encoding") == "gzip" {
		gz, err := gzip.NewReader(r.Body)
		if err != nil {
			http.Error(w, "Bad gzip body", http.StatusBadRequest)
			return
		}
		defer gz.Close()
		body = gz
	}
	cmd := gitcmd.Command(r.Context(), dir, strings.TrimPrefix(service, "git-"), "--stateless-rpc", ".")
	cmd.Env = append(cmd.Env, protocolEnv(r)...)
	cmd.Stdin = body
	w.Header().Set("Content-Type", "application/x-"+service+"-result")
	w.Header().Set("Cache-Control", "no-cache")
	cmd.Stdout = flushWriter{w}
	var stderr strings.Builder
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		slog.Error("git rpc", "service", service, "err", err, "stderr", stderr.String())
	}
}

// flushWriter sends pack data as git writes it, so big clones stream instead of buffering in memory.
type flushWriter struct{ w http.ResponseWriter }

func (f flushWriter) Write(p []byte) (int, error) {
	n, err := f.w.Write(p)
	if fl, ok := f.w.(http.Flusher); ok {
		fl.Flush()
	}
	return n, err
}
