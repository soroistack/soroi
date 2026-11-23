package web

import (
	"bytes"
	"context"
	"database/sql"
	"embed"
	"encoding/json"
	"html"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"plaingit/internal/accounts"
	"plaingit/internal/events"
	"plaingit/internal/gittransport"
	"plaingit/internal/pipelines"
	"plaingit/internal/platform/httpx"
)

//go:embed all:dist
var embedded embed.FS

type Config struct {
	DataDir      string
	BaseURL      string
	SSHHost      string
	SSHPort      int
	OpenSignup   bool
	InstanceName string
	// DevAssets reads the frontend from this folder on each request, so a rebuild shows without a restart.
	DevAssets string
	// LoginProviders are the "Continue with ..." logins, like Google. Empty turns them off.
	LoginProviders []*accounts.OIDC
	// SourceURL is where the source code lives. The landing page shows a Docker setup when it is set.
	SourceURL string
	// PgitPath is the pgit CLI binary served at /download/pgit. Empty means none is offered.
	PgitPath string
	// Pipelines and Events are shared with the SSH server, so a push over SSH wakes waiting runners.
	// NewHandler makes its own when they are nil.
	Pipelines *pipelines.Service
	Events    *events.Dispatcher
}

// rootFiles are icons and other files that browsers and crawlers ask for at fixed paths.
var rootFiles = []string{"favicon.svg", "favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png",
	"icon-maskable-512.png", "og.png", "site.webmanifest", "robots.txt"}

type App struct {
	db        *sql.DB
	cfg       Config
	log       *slog.Logger
	events    *events.Dispatcher
	pipelines *pipelines.Service
	mux       *http.ServeMux
}

func NewHandler(conn *sql.DB, cfg Config) http.Handler {
	if cfg.Pipelines == nil {
		cfg.Pipelines = pipelines.New(conn, cfg.DataDir, cfg.BaseURL)
	}
	if cfg.Events == nil {
		cfg.Events = events.New(conn, cfg.BaseURL, cfg.Pipelines)
	}
	a := &App{db: conn, cfg: cfg, log: slog.Default(), events: cfg.Events, pipelines: cfg.Pipelines}
	git := gittransport.HTTPHandler(gittransport.Deps{DB: conn, DataDir: cfg.DataDir, OnPush: a.events.Push, JobRepo: a.jobRepo})

	mux := http.NewServeMux()
	a.mux = mux
	a.routeAPI(mux)
	mux.HandleFunc("/mcp", a.serveMCP)
	mux.HandleFunc("GET /assets/", a.serveAsset)
	for _, f := range rootFiles {
		mux.HandleFunc("GET /"+f, a.serveAsset)
	}
	mux.HandleFunc("GET /download/plaingit", a.serveBinary)
	mux.HandleFunc("GET /download/pgit", a.servePgit)
	mux.HandleFunc("GET /login/oidc/{provider}", a.oidcStart)
	mux.HandleFunc("GET /login/oidc/{provider}/callback", a.oidcCallback)
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) })
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := gittransport.ParsePath(r.URL.Path); ok {
			git(w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if a.serveRaw(w, r) {
			return
		}
		a.serveApp(w, r)
	})
	return a.withViewer(logRequests(securityHeaders(mux)))
}

// withViewer reads the session cookie, or an access token in the Authorization header for API clients like CI.
func (a *App) withViewer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Only user tokens log a user in. Runner and job tokens are checked by their own endpoints.
		if token, ok := bearerToken(r); ok && strings.HasPrefix(token, "pgt_") && (strings.HasPrefix(r.URL.Path, "/api/") || r.URL.Path == "/mcp") {
			u, err := accounts.UserByToken(r.Context(), a.db, token)
			if err != nil {
				httpx.WriteError(w, r, httpx.Unauthorized())
				return
			}
			r = r.WithContext(httpx.WithViewer(r.Context(), accounts.ViewerOf(u)))
		} else if c, err := r.Cookie(accounts.SessionCookie); err == nil {
			if u, err := accounts.UserBySession(r.Context(), a.db, c.Value); err == nil {
				r = r.WithContext(httpx.WithViewer(r.Context(), accounts.ViewerOf(u)))
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (a *App) jobRepo(ctx context.Context, token string) (int64, error) {
	j, err := a.pipelines.JobByToken(ctx, token)
	if err != nil {
		return 0, err
	}
	return j.RepoID, nil
}

func bearerToken(r *http.Request) (string, bool) {
	h := r.Header.Get("Authorization")
	for _, prefix := range []string{"Bearer ", "bearer ", "token "} {
		if t, ok := strings.CutPrefix(h, prefix); ok {
			return strings.TrimSpace(t), true
		}
	}
	return "", false
}

func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		if !strings.HasPrefix(r.URL.Path, "/assets/") {
			slog.Info("request", "method", r.Method, "path", r.URL.Path, "ms", time.Since(start).Milliseconds())
		}
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "same-origin")
		h.Set("X-Frame-Options", "DENY")
		next.ServeHTTP(w, r)
	})
}

func (a *App) assets() fs.FS {
	if a.cfg.DevAssets != "" {
		return os.DirFS(a.cfg.DevAssets)
	}
	sub, _ := fs.Sub(embedded, "dist")
	return sub
}

func (a *App) serveAsset(w http.ResponseWriter, r *http.Request) {
	// Vite puts a content hash in asset names, so they can be cached forever.
	if strings.HasPrefix(r.URL.Path, "/assets/") && a.cfg.DevAssets == "" {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=86400")
	}
	if strings.HasSuffix(r.URL.Path, ".webmanifest") {
		w.Header().Set("Content-Type", "application/manifest+json")
	}
	http.ServeFileFS(w, r, a.assets(), strings.TrimPrefix(filepath.Clean(r.URL.Path), "/"))
}

// serveApp sends index.html with the page data inlined. The HTTP status matches the page, so a 404 is a real 404.
func (a *App) serveApp(w http.ResponseWriter, r *http.Request) {
	page := a.buildPage(r.Context(), httpx.ViewerFrom(r.Context()), r.URL.RequestURI())
	if page.Redirect != "" {
		http.Redirect(w, r, page.Redirect, page.Status)
		return
	}
	index, err := fs.ReadFile(a.assets(), "index.html")
	if err != nil {
		http.Error(w, "The frontend is not built. Run: make web", http.StatusInternalServerError)
		return
	}
	data, _ := json.Marshal(page)
	title := page.Title
	if title == "" {
		title = a.cfg.InstanceName
	} else {
		title += " · " + a.cfg.InstanceName
	}
	out := bytes.Replace(index, []byte("<!--page-data-->"),
		append(append([]byte(`<script id="page-data" type="application/json">`), data...), []byte("</script>")...), 1)
	out = bytes.Replace(out, []byte("<title>PlainGit</title>"), []byte("<title>"+html.EscapeString(title)+"</title>"), 1)
	out = bytes.Replace(out, []byte("<!--meta-->"), a.metaTags(r, page, title), 1)
	// The saved theme goes on <html> before any script runs, so the page never flashes the wrong theme.
	if page.Viewer != nil {
		out = bytes.Replace(out, []byte(`<html lang="en">`), []byte(`<html lang="en" data-theme-pref="`+html.EscapeString(page.Viewer.Theme)+`">`), 1)
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(page.Status)
	w.Write(out)
}
