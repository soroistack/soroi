package web

import (
	"fmt"
	"html"
	"net/http"
	"os"
	"runtime"
	"strings"
)

const tagline = "Minimal Git hosting. Push, review and merge, with nothing extra. Self-host it as one binary."

// metaTags gives link previews a title, description and image. Crawlers load pages without a session,
// so private repos never reach them.
func (a *App) metaTags(r *http.Request, page *Page, title string) []byte {
	base := strings.TrimRight(a.cfg.BaseURL, "/")
	desc := tagline
	if page.Repo != nil && page.Repo.Description != "" {
		desc = page.Repo.Description
	}
	var b strings.Builder
	tag := func(attr, key, val string) {
		fmt.Fprintf(&b, "<meta %s=\"%s\" content=\"%s\" />\n    ", attr, key, html.EscapeString(val))
	}
	tag("name", "description", desc)
	tag("property", "og:type", "website")
	tag("property", "og:site_name", a.cfg.InstanceName)
	tag("property", "og:title", title)
	tag("property", "og:description", desc)
	tag("property", "og:url", base+r.URL.Path)
	tag("property", "og:image", base+"/og.png")
	tag("property", "og:image:width", "1200")
	tag("property", "og:image:height", "630")
	tag("name", "twitter:card", "summary_large_image")
	return []byte(strings.TrimSpace(b.String()))
}

// serveBinary sends the running binary, so anyone can self-host from any instance.
func (a *App) serveBinary(w http.ResponseWriter, r *http.Request) {
	exe, err := os.Executable()
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="plaingit-%s-%s"`, runtime.GOOS, runtime.GOARCH))
	http.ServeFile(w, r, exe)
}

// servePgit sends the pgit CLI when the server was started with one.
func (a *App) servePgit(w http.ResponseWriter, r *http.Request) {
	if !a.pgitAvailable() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="pgit-%s-%s"`, runtime.GOOS, runtime.GOARCH))
	http.ServeFile(w, r, a.cfg.PgitPath)
}

func (a *App) pgitAvailable() bool {
	if a.cfg.PgitPath == "" {
		return false
	}
	st, err := os.Stat(a.cfg.PgitPath)
	return err == nil && !st.IsDir()
}

func binaryInfo() map[string]any {
	info := map[string]any{"url": "/download/plaingit", "platform": platformName()}
	if exe, err := os.Executable(); err == nil {
		if st, err := os.Stat(exe); err == nil {
			info["size"] = st.Size()
		}
	}
	return info
}

func platformName() string {
	arch := map[string]string{"amd64": "x86-64", "arm64": "ARM64"}[runtime.GOARCH]
	if arch == "" {
		arch = runtime.GOARCH
	}
	osName := map[string]string{"linux": "Linux", "darwin": "macOS", "windows": "Windows"}[runtime.GOOS]
	if osName == "" {
		osName = runtime.GOOS
	}
	return osName + " " + arch
}
