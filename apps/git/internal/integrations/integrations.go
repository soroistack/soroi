package integrations

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"plaingit/internal/platform/httpx"
)

// An integration is a user's GitHub or GitLab account, connected with a personal access token.
// PlainGit uses it to list the account's repositories and to import or mirror them.
type Integration struct {
	ID        int64  `json:"id"`
	Provider  string `json:"provider"`
	BaseURL   string `json:"baseUrl"`
	Login     string `json:"login"`
	CreatedAt int64  `json:"createdAt"`
	token     string
}

func (i *Integration) Token() string { return i.token }

// RemoteRepo is a repository on GitHub or GitLab that the user can import.
type RemoteRepo struct {
	FullName      string `json:"fullName"`
	Description   string `json:"description"`
	CloneURL      string `json:"cloneUrl"`
	WebURL        string `json:"webUrl"`
	DefaultBranch string `json:"defaultBranch"`
	Private       bool   `json:"private"`
}

var client = &http.Client{Timeout: 15 * time.Second}

// allowHTTP lets tests use plain http test servers. Real integrations must use https.
var allowHTTP bool

const defaultGitLab = "https://gitlab.com"

func apiBase(provider, baseURL string) string {
	if provider == "github" {
		return "https://api.github.com"
	}
	return strings.TrimRight(baseURL, "/") + "/api/v4"
}

// githubAPI is where GitHub API calls go. SetGitHubAPI changes it, for a stand-in like a test server.
// Imports through the integration still go to github.com only.
var githubAPI = "https://api.github.com"

// SetGitHubAPI points GitHub API calls at another address. An empty value keeps api.github.com.
func SetGitHubAPI(url string) {
	if url != "" {
		githubAPI = strings.TrimRight(url, "/")
	}
}

func (i *Integration) api() string {
	if i.Provider == "github" {
		return githubAPI
	}
	return apiBase(i.Provider, i.BaseURL)
}

func cleanBase(provider, raw string) (string, error) {
	if provider == "github" {
		return "https://github.com", nil
	}
	if raw == "" {
		return defaultGitLab, nil
	}
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" || (u.Scheme != "https" && !(allowHTTP && u.Scheme == "http")) {
		return "", httpx.BadRequest("Enter the GitLab address as https://gitlab.example.com")
	}
	return strings.TrimRight(u.Scheme+"://"+u.Host+u.Path, "/"), nil
}

// call sends an authorized GET to the provider's API and decodes the JSON answer.
func (i *Integration) call(ctx context.Context, path string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, i.api()+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+i.token)
	req.Header.Set("Accept", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return httpx.BadRequest(fmt.Sprintf("Could not reach %s", i.name()))
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return httpx.BadRequest(fmt.Sprintf("%s did not accept the token. Check that it is valid and can read repositories", i.name()))
	}
	if resp.StatusCode != http.StatusOK {
		return httpx.BadRequest(fmt.Sprintf("%s answered %s", i.name(), resp.Status))
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 16<<20)).Decode(out)
}

func (i *Integration) name() string {
	if i.Provider == "github" {
		return "GitHub"
	}
	return "GitLab"
}

// Connect checks the token with the provider and saves it. Connecting again replaces the old token.
func Connect(ctx context.Context, conn *sql.DB, userID int64, provider, baseURL, token string) (*Integration, error) {
	if provider != "github" && provider != "gitlab" {
		return nil, httpx.BadRequest("Provider must be github or gitlab")
	}
	token = strings.TrimSpace(token)
	if token == "" {
		return nil, httpx.BadRequest("Paste an access token")
	}
	base, err := cleanBase(provider, baseURL)
	if err != nil {
		return nil, err
	}
	i := &Integration{Provider: provider, BaseURL: base, token: token}
	var user struct {
		Login    string `json:"login"`
		Username string `json:"username"`
	}
	if err := i.call(ctx, "/user", &user); err != nil {
		return nil, err
	}
	i.Login = user.Login + user.Username
	now := time.Now().Unix()
	err = conn.QueryRowContext(ctx, `INSERT INTO integrations (user_id, provider, base_url, login, token, created_at) VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT (user_id, provider, base_url) DO UPDATE SET login = excluded.login, token = excluded.token RETURNING id, created_at`,
		userID, provider, base, i.Login, token, now).Scan(&i.ID, &i.CreatedAt)
	return i, err
}

func List(ctx context.Context, conn *sql.DB, userID int64) ([]Integration, error) {
	rows, err := conn.QueryContext(ctx, "SELECT id, provider, base_url, login, token, created_at FROM integrations WHERE user_id = ? ORDER BY provider, base_url", userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Integration{}
	for rows.Next() {
		var i Integration
		if err := rows.Scan(&i.ID, &i.Provider, &i.BaseURL, &i.Login, &i.token, &i.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, i)
	}
	return out, rows.Err()
}

// Get returns one of the user's integrations. Another user's integration looks missing.
func Get(ctx context.Context, conn *sql.DB, userID, id int64) (*Integration, error) {
	var i Integration
	err := conn.QueryRowContext(ctx, "SELECT id, provider, base_url, login, token, created_at FROM integrations WHERE id = ? AND user_id = ?", id, userID).
		Scan(&i.ID, &i.Provider, &i.BaseURL, &i.Login, &i.token, &i.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	return &i, err
}

func Delete(ctx context.Context, conn *sql.DB, userID, id int64) error {
	_, err := conn.ExecContext(ctx, "DELETE FROM integrations WHERE id = ? AND user_id = ?", id, userID)
	return err
}

// Repos lists the account's repositories, most recently active first. query filters by name.
func (i *Integration) Repos(ctx context.Context, query string) ([]RemoteRepo, error) {
	out := []RemoteRepo{}
	q := strings.ToLower(strings.TrimSpace(query))
	if i.Provider == "github" {
		// GitHub has no name filter on this endpoint, so a few pages are read and filtered here.
		for page := 1; page <= 3; page++ {
			var list []struct {
				FullName      string `json:"full_name"`
				Description   string `json:"description"`
				CloneURL      string `json:"clone_url"`
				HTMLURL       string `json:"html_url"`
				DefaultBranch string `json:"default_branch"`
				Private       bool   `json:"private"`
			}
			if err := i.call(ctx, fmt.Sprintf("/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member&page=%d", page), &list); err != nil {
				return nil, err
			}
			for _, r := range list {
				if q == "" || strings.Contains(strings.ToLower(r.FullName), q) {
					out = append(out, RemoteRepo{r.FullName, r.Description, r.CloneURL, r.HTMLURL, r.DefaultBranch, r.Private})
				}
			}
			if len(list) < 100 {
				break
			}
		}
		return out, nil
	}
	var list []struct {
		Path          string `json:"path_with_namespace"`
		Description   string `json:"description"`
		CloneURL      string `json:"http_url_to_repo"`
		WebURL        string `json:"web_url"`
		DefaultBranch string `json:"default_branch"`
		Visibility    string `json:"visibility"`
	}
	path := "/projects?membership=true&simple=true&per_page=100&order_by=last_activity_at"
	if q != "" {
		path += "&search=" + url.QueryEscape(q)
	}
	if err := i.call(ctx, path, &list); err != nil {
		return nil, err
	}
	for _, r := range list {
		out = append(out, RemoteRepo{r.Path, r.Description, r.CloneURL, r.WebURL, r.DefaultBranch, r.Visibility != "public"})
	}
	return out, nil
}
