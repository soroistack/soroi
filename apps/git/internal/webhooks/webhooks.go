package webhooks

import (
	"context"
	"database/sql"
	"net/url"
	"slices"
	"strings"
	"time"

	"plaingit/internal/platform/httpx"
)

var Events = []string{"push", "merge_request"}

type Hook struct {
	ID         int64      `json:"id"`
	URL        string     `json:"url"`
	HasSecret  bool       `json:"hasSecret"`
	Events     []string   `json:"events"`
	Active     bool       `json:"active"`
	CreatedAt  int64      `json:"createdAt"`
	Deliveries []Delivery `json:"deliveries"`
	secret     string
}

type Delivery struct {
	ID         int64  `json:"id"`
	Event      string `json:"event"`
	Status     int    `json:"status"`
	Error      string `json:"error,omitempty"`
	DurationMs int64  `json:"durationMs"`
	CreatedAt  int64  `json:"createdAt"`
}

type Input struct {
	URL    string   `json:"url"`
	Secret string   `json:"secret"`
	Events []string `json:"events"`
}

func validURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

// Create adds a hook and returns its ID.
func Create(ctx context.Context, conn *sql.DB, repoID int64, in Input) (int64, error) {
	in.URL = strings.TrimSpace(in.URL)
	if !validURL(in.URL) {
		return 0, httpx.BadRequest("Enter an http or https URL")
	}
	events := []string{}
	for _, e := range in.Events {
		if slices.Contains(Events, e) && !slices.Contains(events, e) {
			events = append(events, e)
		}
	}
	if len(events) == 0 {
		return 0, httpx.BadRequest("Pick at least one event")
	}
	res, err := conn.ExecContext(ctx, "INSERT INTO webhooks (repo_id, url, secret, events, created_at) VALUES (?, ?, ?, ?, ?)",
		repoID, in.URL, in.Secret, strings.Join(events, ","), time.Now().Unix())
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func Delete(ctx context.Context, conn *sql.DB, repoID, hookID int64) error {
	_, err := conn.ExecContext(ctx, "DELETE FROM webhooks WHERE id = ? AND repo_id = ?", hookID, repoID)
	return err
}

func listHooks(ctx context.Context, conn *sql.DB, repoID int64, event string) ([]Hook, error) {
	rows, err := conn.QueryContext(ctx, "SELECT id, url, secret, events, active, created_at FROM webhooks WHERE repo_id = ? ORDER BY id", repoID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Hook{}
	for rows.Next() {
		var h Hook
		var events string
		if err := rows.Scan(&h.ID, &h.URL, &h.secret, &events, &h.Active, &h.CreatedAt); err != nil {
			return nil, err
		}
		h.Events = strings.Split(events, ",")
		h.HasSecret = h.secret != ""
		if event == "" || event == "ping" || (h.Active && slices.Contains(h.Events, event)) {
			out = append(out, h)
		}
	}
	return out, rows.Err()
}

// List returns the repo's hooks with their last deliveries, for the settings page.
func List(ctx context.Context, conn *sql.DB, repoID int64) ([]Hook, error) {
	hooks, err := listHooks(ctx, conn, repoID, "")
	if err != nil {
		return nil, err
	}
	for i := range hooks {
		hooks[i].Deliveries, err = recentDeliveries(ctx, conn, hooks[i].ID)
		if err != nil {
			return nil, err
		}
	}
	return hooks, nil
}

func recentDeliveries(ctx context.Context, conn *sql.DB, hookID int64) ([]Delivery, error) {
	rows, err := conn.QueryContext(ctx, `SELECT id, event, status, error, duration_ms, created_at FROM webhook_deliveries
WHERE webhook_id = ? ORDER BY id DESC LIMIT 10`, hookID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Delivery{}
	for rows.Next() {
		var d Delivery
		if err := rows.Scan(&d.ID, &d.Event, &d.Status, &d.Error, &d.DurationMs, &d.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}
