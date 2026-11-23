package web_test

import (
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"plaingit/internal/accounts"
	"plaingit/internal/web"
)

// fakeProvider is a minimal OIDC provider. It checks the client secret and the PKCE verifier like a real one.
type fakeProvider struct {
	srv       *httptest.Server
	challenge string
	userinfo  map[string]any
	pkce      bool
	id        string
}

func newFakeProvider(t *testing.T, id string, pkce bool) *fakeProvider {
	p := &fakeProvider{id: id, pkce: pkce}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /.well-known/openid-configuration", func(w http.ResponseWriter, r *http.Request) {
		doc := map[string]any{
			"issuer": p.srv.URL, "authorization_endpoint": p.srv.URL + "/authorize",
			"token_endpoint": p.srv.URL + "/token", "userinfo_endpoint": p.srv.URL + "/userinfo",
		}
		if p.pkce {
			doc["code_challenge_methods_supported"] = []string{"S256"}
		}
		json.NewEncoder(w).Encode(doc)
	})
	mux.HandleFunc("POST /token", func(w http.ResponseWriter, r *http.Request) {
		id, secret, _ := r.BasicAuth()
		r.ParseForm()
		pkceOK := !p.pkce && r.Form.Get("code_verifier") == "" || p.pkce && accounts.PKCEChallenge(r.Form.Get("code_verifier")) == p.challenge
		if id != "gl" || secret != "shh" || r.Form.Get("code") != "good-code" || !pkceOK {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(map[string]string{"error": "invalid_grant"})
			return
		}
		json.NewEncoder(w).Encode(map[string]string{"access_token": "at-1", "token_type": "Bearer"})
	})
	mux.HandleFunc("GET /userinfo", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer at-1" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(p.userinfo)
	})
	p.srv = httptest.NewServer(mux)
	t.Cleanup(p.srv.Close)
	return p
}

// oidcLogin runs the browser side of the login and returns the client and the final redirect.
func oidcLogin(t *testing.T, e *env, p *fakeProvider, tamperState bool) (*http.Client, string) {
	jar, _ := cookiejar.New(nil)
	c := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := c.Get(e.srv.URL + "/login/oidc/" + p.id + "?next=/alice")
	if err != nil {
		t.Fatal(err)
	}
	auth, _ := url.Parse(resp.Header.Get("Location"))
	if !strings.HasPrefix(auth.String(), p.srv.URL+"/authorize") {
		t.Fatalf("start redirected to %q", auth)
	}
	q := auth.Query()
	p.challenge = q.Get("code_challenge")
	state := q.Get("state")
	if tamperState {
		state = "forged"
	}
	resp, err = c.Get(e.srv.URL + "/login/oidc/" + p.id + "/callback?code=good-code&state=" + url.QueryEscape(state))
	if err != nil {
		t.Fatal(err)
	}
	return c, resp.Header.Get("Location")
}

func viewerName(e *env, c *http.Client) string {
	_, out := e.do(c, "GET", "/api/page?path=/", nil, nil)
	v, _ := out["viewer"].(map[string]any)
	if v == nil {
		return ""
	}
	return v["username"].(string)
}

func TestOIDCLogin(t *testing.T) {
	p := newFakeProvider(t, "sso", true)
	pub := newFakeProvider(t, "google", false)
	sso := accounts.NewOIDC(accounts.OIDCConfig{ID: "sso", Issuer: p.srv.URL, ClientID: "gl", ClientSecret: "shh", Name: "Fake", OwnSignups: true})
	google := accounts.NewOIDC(accounts.OIDCConfig{ID: "google", Issuer: pub.srv.URL, ClientID: "gl", ClientSecret: "shh", Name: "Google"})
	e := newEnv(t, web.Config{LoginProviders: []*accounts.OIDC{sso, google}})
	// The redirect URLs need the test server's address, which exists only after newEnv.
	*sso = *accounts.NewOIDC(accounts.OIDCConfig{ID: "sso", Issuer: p.srv.URL, ClientID: "gl", ClientSecret: "shh", Name: "Fake", OwnSignups: true, RedirectURL: e.srv.URL + "/login/oidc/sso/callback"})
	*google = *accounts.NewOIDC(accounts.OIDCConfig{ID: "google", Issuer: pub.srv.URL, ClientID: "gl", ClientSecret: "shh", Name: "Google", RedirectURL: e.srv.URL + "/login/oidc/google/callback"})

	p.userinfo = map[string]any{"sub": "u-1", "email": "dana@example.com", "email_verified": true, "preferred_username": "Dana Smith"}
	c, to := oidcLogin(t, e, p, false)
	if to != "/alice" {
		t.Fatalf("login redirected to %q, want /alice", to)
	}
	if got := viewerName(e, c); got != "dana-smith" {
		t.Fatalf("new OIDC user is %q, want dana-smith", got)
	}
	c, _ = oidcLogin(t, e, p, false)
	if got := viewerName(e, c); got != "dana-smith" {
		t.Fatalf("second login is %q, want the same account", got)
	}

	p.userinfo = map[string]any{"sub": "u-2", "email": "alice@example.com", "email_verified": true}
	c, _ = oidcLogin(t, e, p, false)
	if got := viewerName(e, c); got != "alice" {
		t.Fatalf("verified email login is %q, want it linked to alice", got)
	}

	p.userinfo = map[string]any{"sub": "u-3", "email": "bob@example.com", "email_verified": false, "preferred_username": "bob"}
	c, _ = oidcLogin(t, e, p, false)
	if got := viewerName(e, c); got == "bob" || got == "" {
		t.Fatalf("unverified email login is %q, want a new account, not bob", got)
	}

	c, to = oidcLogin(t, e, p, true)
	if to != "/login?error=state" || viewerName(e, c) != "" {
		t.Fatalf("forged state: redirect %q, viewer %q", to, viewerName(e, c))
	}
	login := e.page(&http.Client{}, "/login?error=state")
	if len(login["providers"].([]any)) != 2 || login["error"] == "" {
		t.Fatalf("login page data %v", login)
	}
	if e.page(&http.Client{}, "/login?error=<b>hi</b>")["error"] != "" {
		t.Fatal("login page shows an unknown error text")
	}

	// A public provider without PKCE, like SimpleLogin. Sign-up is closed, so a new person is refused,
	// but someone whose verified email has an account gets in.
	pub.userinfo = map[string]any{"sub": "g-1", "email": "stranger@example.com", "email_verified": true}
	c, to = oidcLogin(t, e, pub, false)
	if to != "/login?error=closed" || viewerName(e, c) != "" {
		t.Fatalf("closed sign-up: redirect %q, viewer %q", to, viewerName(e, c))
	}
	pub.userinfo = map[string]any{"sub": "g-2", "email": "bob@example.com", "email_verified": true}
	c, _ = oidcLogin(t, e, pub, false)
	if got := viewerName(e, c); got != "bob" {
		t.Fatalf("google login with bob's email is %q", got)
	}
}
