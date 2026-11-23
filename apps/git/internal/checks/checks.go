package checks

import (
	"context"
	"database/sql"
	"net/url"
	"regexp"
	"strings"
	"time"

	"plaingit/internal/platform/httpx"
)

// Status is one CI job result on a commit. The field names follow GitHub's commit status API,
// so CI tools that already speak it need few changes.
type Status struct {
	Context     string `json:"context"`
	State       string `json:"state"`
	Description string `json:"description"`
	TargetURL   string `json:"target_url"`
	CreatedAt   int64  `json:"created_at"`
	UpdatedAt   int64  `json:"updated_at"`
}

type Input struct {
	State       string `json:"state"`
	Context     string `json:"context"`
	Description string `json:"description"`
	TargetURL   string `json:"target_url"`
}

var fullSHA = regexp.MustCompile(`^[0-9a-f]{40}$`)

var validStates = map[string]bool{"pending": true, "success": true, "failure": true, "error": true}

func Set(ctx context.Context, conn *sql.DB, repoID, userID int64, sha string, in Input) (*Status, error) {
	if !fullSHA.MatchString(sha) {
		return nil, httpx.BadRequest("sha must be a full 40-character commit SHA")
	}
	if !validStates[in.State] {
		return nil, httpx.BadRequest("state must be pending, success, failure or error")
	}
	in.Context = strings.TrimSpace(in.Context)
	if in.Context == "" {
		in.Context = "default"
	}
	if len(in.Context) > 100 || len(in.Description) > 300 {
		return nil, httpx.BadRequest("context can have 100 characters and description 300")
	}
	if in.TargetURL != "" {
		u, err := url.Parse(in.TargetURL)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
			return nil, httpx.BadRequest("target_url must be an http or https URL")
		}
	}
	now := time.Now().Unix()
	_, err := conn.ExecContext(ctx, `INSERT INTO commit_statuses (repo_id, sha, context, state, description, target_url, creator_id, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (repo_id, sha, context) DO UPDATE SET state = excluded.state, description = excluded.description,
  target_url = excluded.target_url, creator_id = excluded.creator_id, updated_at = excluded.updated_at`,
		repoID, sha, in.Context, in.State, in.Description, in.TargetURL, creator(userID), now, now)
	if err != nil {
		return nil, err
	}
	return &Status{Context: in.Context, State: in.State, Description: in.Description, TargetURL: in.TargetURL, CreatedAt: now, UpdatedAt: now}, nil
}

func ForCommit(ctx context.Context, conn *sql.DB, repoID int64, sha string) ([]Status, error) {
	rows, err := conn.QueryContext(ctx, `SELECT context, state, description, target_url, created_at, updated_at
FROM commit_statuses WHERE repo_id = ? AND sha = ? ORDER BY context`, repoID, sha)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Status{}
	for rows.Next() {
		var s Status
		if err := rows.Scan(&s.Context, &s.State, &s.Description, &s.TargetURL, &s.CreatedAt, &s.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// creator is NULL for results that come from PlainGit's own pipelines instead of a user.
func creator(userID int64) any {
	if userID == 0 {
		return nil
	}
	return userID
}

// Combine reduces many job results to one state. Any failure wins, then any pending, then success.
func Combine(states []string) string {
	if len(states) == 0 {
		return ""
	}
	pending := false
	for _, s := range states {
		if s == "failure" || s == "error" {
			return "failure"
		}
		if s == "pending" {
			pending = true
		}
	}
	if pending {
		return "pending"
	}
	return "success"
}

func CombinedOf(list []Status) string {
	states := make([]string, len(list))
	for i, s := range list {
		states[i] = s.State
	}
	return Combine(states)
}

// Summaries returns the combined state for each commit that has results. Commits without results are left out.
func Summaries(ctx context.Context, conn *sql.DB, repoID int64, shas []string) (map[string]string, error) {
	out := map[string]string{}
	if len(shas) == 0 {
		return out, nil
	}
	args := []any{repoID}
	marks := make([]string, len(shas))
	for i, s := range shas {
		marks[i] = "?"
		args = append(args, s)
	}
	rows, err := conn.QueryContext(ctx, "SELECT sha, state FROM commit_statuses WHERE repo_id = ? AND sha IN ("+strings.Join(marks, ",")+")", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	bySHA := map[string][]string{}
	for rows.Next() {
		var sha, state string
		if err := rows.Scan(&sha, &state); err != nil {
			return nil, err
		}
		bySHA[sha] = append(bySHA[sha], state)
	}
	for sha, states := range bySHA {
		out[sha] = Combine(states)
	}
	return out, rows.Err()
}
