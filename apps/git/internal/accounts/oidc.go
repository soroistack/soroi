package accounts

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"

	"plaingit/internal/platform/httpx"
)

type OIDCConfig struct {
	// ID names the provider in URLs, like "google" in /login/oidc/google.
	ID           string
	Issuer       string
	ClientID     string
	ClientSecret string
	// Name is the provider name on the login button, like "Google" or "Keycloak".
	Name        string
	RedirectURL string
	// OwnSignups is true for a company's own login server, which decides who may log in. Public
	// providers like Google set it false, so they follow the server's sign-up setting.
	OwnSignups bool
}

type OIDC struct {
	cfg    OIDCConfig
	client *http.Client
	mu     sync.Mutex
	disc   *discovery
}

type discovery struct {
	Issuer                string   `json:"issuer"`
	AuthorizationEndpoint string   `json:"authorization_endpoint"`
	TokenEndpoint         string   `json:"token_endpoint"`
	UserinfoEndpoint      string   `json:"userinfo_endpoint"`
	TokenAuthMethods      []string `json:"token_endpoint_auth_methods_supported"`
	PKCEMethods           []string `json:"code_challenge_methods_supported"`
}

// usePKCE is true when the provider says it supports S256. Some, like SimpleLogin, do not list it.
func (d *discovery) usePKCE() bool { return contains(d.PKCEMethods, "S256") }

type OIDCClaims struct {
	Subject           string `json:"sub"`
	Email             string `json:"email"`
	EmailVerified     bool   `json:"email_verified"`
	PreferredUsername string `json:"preferred_username"`
	Name              string `json:"name"`
}

func NewOIDC(cfg OIDCConfig) *OIDC {
	cfg.Issuer = strings.TrimRight(cfg.Issuer, "/")
	if cfg.Name == "" {
		cfg.Name = "SSO"
	}
	return &OIDC{cfg: cfg, client: &http.Client{Timeout: 15 * time.Second}}
}

func (o *OIDC) Name() string { return o.cfg.Name }

func (o *OIDC) ID() string { return o.cfg.ID }

func (o *OIDC) OwnSignups() bool { return o.cfg.OwnSignups }

// discover reads the provider's endpoints once. A failed read is retried on the next login.
func (o *OIDC) discover(ctx context.Context) (*discovery, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if o.disc != nil {
		return o.disc, nil
	}
	var d discovery
	if err := o.getJSON(ctx, o.cfg.Issuer+"/.well-known/openid-configuration", "", &d); err != nil {
		return nil, err
	}
	// The issuer check stops a wrong or spoofed discovery document from being used.
	if strings.TrimRight(d.Issuer, "/") != o.cfg.Issuer {
		return nil, fmt.Errorf("oidc: discovery issuer %q does not match %q", d.Issuer, o.cfg.Issuer)
	}
	if d.AuthorizationEndpoint == "" || d.TokenEndpoint == "" || d.UserinfoEndpoint == "" {
		return nil, errors.New("oidc: provider does not list authorization, token and userinfo endpoints")
	}
	o.disc = &d
	return o.disc, nil
}

func (o *OIDC) getJSON(ctx context.Context, u, bearer string, v any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	resp, err := o.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("oidc: GET %s: %s", u, resp.Status)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(v)
}

// PKCEChallenge derives the S256 challenge that goes to the provider. The verifier stays in a cookie.
func PKCEChallenge(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func NewOIDCSecret() string { return randomSecret() + randomSecret() }

func (o *OIDC) AuthURL(ctx context.Context, state, verifier string) (string, error) {
	d, err := o.discover(ctx)
	if err != nil {
		return "", err
	}
	q := url.Values{
		"response_type": {"code"},
		"client_id":     {o.cfg.ClientID},
		"redirect_uri":  {o.cfg.RedirectURL},
		"scope":         {"openid email profile"},
		"state":         {state},
	}
	if d.usePKCE() {
		q.Set("code_challenge", PKCEChallenge(verifier))
		q.Set("code_challenge_method", "S256")
	}
	sep := "?"
	if strings.Contains(d.AuthorizationEndpoint, "?") {
		sep = "&"
	}
	return d.AuthorizationEndpoint + sep + q.Encode(), nil
}

// Exchange trades the code for an access token and reads the user from the userinfo endpoint.
// Both calls go straight to the provider over TLS, so the ID token signature does not need a check.
func (o *OIDC) Exchange(ctx context.Context, code, verifier string) (*OIDCClaims, error) {
	d, err := o.discover(ctx)
	if err != nil {
		return nil, err
	}
	form := url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {o.cfg.RedirectURL}}
	if d.usePKCE() {
		form.Set("code_verifier", verifier)
	}
	postAuth := len(d.TokenAuthMethods) > 0 && !contains(d.TokenAuthMethods, "client_secret_basic") && contains(d.TokenAuthMethods, "client_secret_post")
	if postAuth {
		form.Set("client_id", o.cfg.ClientID)
		form.Set("client_secret", o.cfg.ClientSecret)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, d.TokenEndpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	if !postAuth {
		req.SetBasicAuth(url.QueryEscape(o.cfg.ClientID), url.QueryEscape(o.cfg.ClientSecret))
	}
	resp, err := o.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var tok struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
	}
	json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&tok)
	if resp.StatusCode != http.StatusOK || tok.AccessToken == "" {
		return nil, fmt.Errorf("oidc: token exchange failed: %s %s", resp.Status, tok.Error)
	}
	var claims OIDCClaims
	if err := o.getJSON(ctx, d.UserinfoEndpoint, tok.AccessToken, &claims); err != nil {
		return nil, err
	}
	if claims.Subject == "" {
		return nil, errors.New("oidc: userinfo has no sub")
	}
	return &claims, nil
}

func contains(list []string, s string) bool {
	for _, v := range list {
		if v == s {
			return true
		}
	}
	return false
}

var notSlug = regexp.MustCompile(`[^a-z0-9-]+`)

func usernameFrom(c *OIDCClaims) string {
	raw := c.PreferredUsername
	if raw == "" {
		raw, _, _ = strings.Cut(c.Email, "@")
	}
	s := strings.Trim(notSlug.ReplaceAllString(strings.ToLower(raw), "-"), "-")
	if len(s) > 30 {
		s = s[:30]
	}
	if s == "" {
		s = "user"
	}
	return s
}

// ErrSignupClosed means the login is valid but would make a new account, and sign-up is closed.
var ErrSignupClosed = errors.New("oidc: sign-up is closed")

// LoginOIDC finds the account for the provider's user. It links an existing account by verified email,
// or creates a new one when canCreate is true.
func LoginOIDC(ctx context.Context, conn *sql.DB, issuer string, c *OIDCClaims, canCreate bool) (*User, error) {
	var userID int64
	err := conn.QueryRowContext(ctx, "SELECT user_id FROM oidc_identities WHERE issuer = ? AND subject = ?", issuer, c.Subject).Scan(&userID)
	if err == nil {
		return UserByID(ctx, conn, userID)
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}

	var u *User
	if c.Email != "" && c.EmailVerified {
		u, _, err = scanUser(conn.QueryRowContext(ctx, userSelect+"WHERE u.email = ?", c.Email))
		if err != nil {
			var he *httpx.Error
			if !errors.As(err, &he) {
				return nil, err
			}
			u = nil
		}
	}
	if u == nil && !canCreate {
		return nil, ErrSignupClosed
	}
	if u == nil {
		email := c.Email
		if email == "" || !c.EmailVerified {
			host := issuer
			if p, err := url.Parse(issuer); err == nil {
				host = p.Hostname()
			}
			email = c.Subject + "@" + host
		}
		base := usernameFrom(c)
		name := base
		for i := 2; ; i++ {
			if ValidSlug(name) {
				u, err = insertUser(ctx, conn, name, email, noPassword)
				if err == nil {
					break
				}
				var he *httpx.Error
				if !errors.As(err, &he) || he.Message != "That username is taken" {
					return nil, err
				}
			}
			if i > 50 {
				return nil, errors.New("oidc: no free username")
			}
			name = fmt.Sprintf("%s-%d", base, i)
		}
	}
	if _, err := conn.ExecContext(ctx, "INSERT INTO oidc_identities (issuer, subject, user_id) VALUES (?, ?, ?)", issuer, c.Subject, u.ID); err != nil {
		return nil, err
	}
	return u, nil
}

func (o *OIDC) Issuer() string { return o.cfg.Issuer }
