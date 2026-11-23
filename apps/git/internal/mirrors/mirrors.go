package mirrors

import (
	"context"
	"database/sql"
	"encoding/base64"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

const fetchTimeout = 15 * time.Minute

// insecureTLS turns off certificate checks. Only tests set it, for a self-signed test server.
var insecureTLS bool

type ImportInput struct {
	repos.CreateInput
	URL    string `json:"url"`
	Token  string `json:"token"`
	Mirror bool   `json:"mirror"`
	// IntegrationID uses the token of a connected GitHub or GitLab account instead of Token.
	IntegrationID int64 `json:"integrationId"`
}

// cleanURL accepts only https remotes and drops any user:password part, so credentials live only in the token field.
func cleanURL(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.Host == "" || strings.HasPrefix(u.Host, "-") {
		return "", httpx.BadRequest("Enter an https URL, like https://github.com/owner/repo.git")
	}
	u.User = nil
	u.Fragment = ""
	return u.String(), nil
}

// fetchEnv limits git to https and sends the token as a header. The token never lands in a URL or in the repo config.
func fetchEnv(token string) []string {
	pairs := []string{"protocol.allow", "never", "protocol.https.allow", "always", "credential.helper", ""}
	if insecureTLS {
		pairs = append(pairs, "http.sslVerify", "false")
	}
	if token != "" {
		basic := base64.StdEncoding.EncodeToString([]byte("x-access-token:" + token))
		pairs = append(pairs, "http.extraHeader", "Authorization: Basic "+basic)
	}
	return gitcmd.ConfigEnv(pairs...)
}

// Import creates a repo and copies every branch and tag from the remote. With Mirror set, the repo keeps
// fetching from the remote and refuses pushes.
func Import(ctx context.Context, conn *sql.DB, dataDir string, viewer *httpx.Viewer, in ImportInput) (*repos.Repo, error) {
	remote, err := cleanURL(in.URL)
	if err != nil {
		return nil, err
	}
	if in.Name == "" {
		in.Name = strings.TrimSuffix(remote[strings.LastIndex(remote, "/")+1:], ".git")
	}
	repo, err := repos.Create(ctx, conn, dataDir, viewer, in.CreateInput)
	if err != nil {
		return nil, err
	}
	if err := fetch(ctx, repo.Dir, remote, in.Token); err != nil {
		repos.Delete(ctx, conn, repo, repos.RoleAdmin)
		slog.Warn("import failed", "url", remote, "err", err)
		return nil, httpx.BadRequest("Could not fetch from that URL. Check the URL, and add a token for a private repo")
	}
	setHeadFromRemote(ctx, repo.Dir, remote, in.Token)
	now := time.Now().Unix()
	if in.Mirror {
		conn.ExecContext(ctx, "UPDATE repos SET mirror_url = ?, mirror_token = ?, mirror_synced_at = ? WHERE id = ?", remote, in.Token, now, repo.ID)
		repo.MirrorURL, repo.MirrorSyncedAt = remote, &now
	}
	repos.MarkPushed(ctx, conn, repo.ID)
	return repo, nil
}

func fetch(ctx context.Context, dir, remote, token string) error {
	_, err := gitcmd.Exec(ctx, dir, fetchTimeout, fetchEnv(token), "", "fetch", "--prune", "--no-tags", "--quiet", "--end-of-options",
		remote, "+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*")
	return err
}

// setHeadFromRemote makes the default branch match the remote's.
func setHeadFromRemote(ctx context.Context, dir, remote, token string) {
	out, err := gitcmd.Exec(ctx, dir, time.Minute, fetchEnv(token), "", "ls-remote", "--symref", "--end-of-options", remote, "HEAD")
	if err == nil {
		for _, line := range strings.Split(string(out), "\n") {
			if ref, ok := strings.CutPrefix(line, "ref: "); ok {
				if name, _, ok := strings.Cut(ref, "\t"); ok && strings.HasPrefix(name, "refs/heads/") {
					gitcmd.Output(ctx, dir, "symbolic-ref", "HEAD", name)
					return
				}
			}
		}
	}
	repos.FixHead(ctx, dir)
}

// Sync fetches a mirror once. It returns the changed refs, so the caller can update MRs and send webhooks.
func Sync(ctx context.Context, conn *sql.DB, repo *repos.Repo) ([]repos.RefChange, error) {
	if !repo.IsMirror() {
		return nil, httpx.BadRequest("This repository is not a mirror")
	}
	before := repos.SnapshotRefs(ctx, repo.Dir)
	now := time.Now().Unix()
	if err := fetch(ctx, repo.Dir, repo.MirrorURL, repo.MirrorToken); err != nil {
		conn.ExecContext(ctx, "UPDATE repos SET mirror_synced_at = ?, mirror_error = ? WHERE id = ?", now, "Fetch failed. Check the URL and token.", repo.ID)
		slog.Warn("mirror sync failed", "repo", repo.ID, "err", err)
		return nil, httpx.BadRequest("Fetch failed. Check the URL and token")
	}
	conn.ExecContext(ctx, "UPDATE repos SET mirror_synced_at = ?, mirror_error = '' WHERE id = ?", now, repo.ID)
	changes := repos.AfterPush(ctx, conn, repo, before)
	return changes, nil
}

// StopMirroring turns a mirror into a normal repo that accepts pushes. The token is deleted.
func StopMirroring(ctx context.Context, conn *sql.DB, repo *repos.Repo) error {
	_, err := conn.ExecContext(ctx, "UPDATE repos SET mirror_url = '', mirror_token = '', mirror_error = '' WHERE id = ?", repo.ID)
	return err
}

// Loop syncs every mirror at the interval until ctx ends. Mirrors sync one at a time to keep memory low.
func Loop(ctx context.Context, conn *sql.DB, dataDir string, interval time.Duration, onPush repos.PushFunc) {
	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
		list, err := repos.ListMirrors(ctx, conn, dataDir)
		if err != nil {
			slog.Error("list mirrors", "err", err)
			continue
		}
		for i := range list {
			changes, err := Sync(ctx, conn, &list[i])
			if err == nil && len(changes) > 0 && onPush != nil {
				onPush(ctx, &list[i], nil, changes)
			}
		}
	}
}
