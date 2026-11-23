package events

import (
	"context"
	"database/sql"
	"fmt"
	"log/slog"
	"strings"

	"plaingit/internal/browse"
	"plaingit/internal/mergerequests"
	"plaingit/internal/pipelines"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
	"plaingit/internal/webhooks"
)

// Dispatcher turns pushes and MR actions into MR updates and webhook deliveries.
type Dispatcher struct {
	db        *sql.DB
	baseURL   string
	pipelines *pipelines.Service
}

func New(conn *sql.DB, baseURL string, pipes *pipelines.Service) *Dispatcher {
	return &Dispatcher{db: conn, baseURL: strings.TrimRight(baseURL, "/"), pipelines: pipes}
}

type RepoInfo struct {
	FullName string `json:"full_name"`
	Name     string `json:"name"`
	Owner    string `json:"owner"`
	URL      string `json:"url"`
	CloneURL string `json:"clone_url"`
	Private  bool   `json:"private"`
}

type UserInfo struct {
	Username string `json:"username"`
}

type CommitInfo struct {
	ID      string `json:"id"`
	Message string `json:"message"`
	Author  string `json:"author"`
	URL     string `json:"url"`
}

type PushPayload struct {
	Event      string       `json:"event"`
	Ref        string       `json:"ref"`
	Before     string       `json:"before"`
	After      string       `json:"after"`
	Created    bool         `json:"created"`
	Deleted    bool         `json:"deleted"`
	Commits    []CommitInfo `json:"commits"`
	Repository RepoInfo     `json:"repository"`
	Pusher     *UserInfo    `json:"pusher"`
}

type MRInfo struct {
	Number       int64  `json:"number"`
	Title        string `json:"title"`
	State        string `json:"state"`
	SourceBranch string `json:"source_branch"`
	TargetBranch string `json:"target_branch"`
	HeadSHA      string `json:"head_sha"`
	Author       string `json:"author"`
	URL          string `json:"url"`
}

type MRPayload struct {
	Event        string    `json:"event"`
	Action       string    `json:"action"`
	MergeRequest MRInfo    `json:"merge_request"`
	Repository   RepoInfo  `json:"repository"`
	Sender       *UserInfo `json:"sender"`
}

func (d *Dispatcher) repoInfo(r *repos.Repo) RepoInfo {
	web := d.baseURL + "/" + r.Namespace + "/" + r.Name
	return RepoInfo{FullName: r.Namespace + "/" + r.Name, Name: r.Name, Owner: r.Namespace, URL: web, CloneURL: web + ".git", Private: r.IsPrivate}
}

func userInfo(v *httpx.Viewer) *UserInfo {
	if v == nil {
		return nil
	}
	return &UserInfo{Username: v.Username}
}

// Push matches repos.PushFunc. It runs after every push, mirror sync and in-app merge.
func (d *Dispatcher) Push(ctx context.Context, r *repos.Repo, pusher *httpx.Viewer, changes []repos.RefChange) {
	updates := mergerequests.SyncAfterPush(ctx, d.db, r, changes)
	for _, c := range changes {
		webhooks.Fire(d.db, r.ID, "push", d.pushPayload(ctx, r, pusher, c))
	}
	for _, u := range updates {
		d.MergeRequest(r, pusher, &u.MR, u.Action)
	}
	// Mirror syncs have no pusher. They start no pipelines, so a mirror never runs CI by surprise.
	if pusher == nil || d.pipelines == nil {
		return
	}
	for _, c := range changes {
		if c.After == repos.ZeroSHA {
			continue
		}
		if _, err := d.pipelines.CreateForPush(ctx, r, c.Ref, c.After, pusher.UserID); err != nil {
			slog.Error("create pipeline", "repo", r.ID, "ref", c.Ref, "err", err)
		}
	}
}

const maxPayloadCommits = 20

func (d *Dispatcher) pushPayload(ctx context.Context, r *repos.Repo, pusher *httpx.Viewer, c repos.RefChange) PushPayload {
	p := PushPayload{Event: "push", Ref: c.Ref, Before: c.Before, After: c.After, Created: c.Before == repos.ZeroSHA,
		Deleted: c.After == repos.ZeroSHA, Commits: []CommitInfo{}, Repository: d.repoInfo(r), Pusher: userInfo(pusher)}
	if p.Deleted || strings.HasPrefix(c.Ref, "refs/tags/") {
		return p
	}
	var commits []browse.Commit
	if p.Created {
		commits, _, _ = browse.Log(ctx, r.Dir, c.After, "", 0, maxPayloadCommits)
	} else {
		commits, _ = browse.RangeLog(ctx, r.Dir, c.Before, c.After, maxPayloadCommits)
	}
	for _, cm := range commits {
		p.Commits = append(p.Commits, CommitInfo{ID: cm.SHA, Message: cm.Subject, Author: cm.AuthorName,
			URL: fmt.Sprintf("%s/commit/%s", p.Repository.URL, cm.SHA)})
	}
	return p
}

// MergeRequest sends a merge_request webhook. Action is opened, updated, merged, closed or reopened.
func (d *Dispatcher) MergeRequest(r *repos.Repo, sender *httpx.Viewer, m *mergerequests.MR, action string) {
	info := d.repoInfo(r)
	webhooks.Fire(d.db, r.ID, "merge_request", MRPayload{
		Event: "merge_request", Action: action, Repository: info, Sender: userInfo(sender),
		MergeRequest: MRInfo{Number: m.Number, Title: m.Title, State: m.State, SourceBranch: m.SourceBranch, TargetBranch: m.TargetBranch,
			HeadSHA: m.HeadSHA, Author: m.Author, URL: fmt.Sprintf("%s/merge_requests/%d", info.URL, m.Number)},
	})
}

// Ping is the body of a test delivery.
func (d *Dispatcher) Ping(r *repos.Repo, sender *httpx.Viewer) any {
	return map[string]any{"event": "ping", "repository": d.repoInfo(r), "sender": userInfo(sender)}
}
