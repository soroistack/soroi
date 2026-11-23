package web

import (
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"

	"plaingit/internal/accounts"
)

const oidcCookie = "plaingit_oidc"

// The callback passes an error code, not text, so a crafted link cannot put its own message on the login page.
var oidcErrors = map[string]string{
	"expired":  "The login took too long. Try again.",
	"refused":  "The login provider refused the login.",
	"state":    "The login could not be checked. Try again.",
	"exchange": "The login provider did not confirm the login.",
	"account":  "Could not log in with this account.",
	"session":  "Could not start a session.",
	"closed":   "This account is new here, and sign-up is closed on this server. Ask an admin to add you.",
}

func (a *App) provider(id string) *accounts.OIDC {
	for _, p := range a.cfg.LoginProviders {
		if p.ID() == id {
			return p
		}
	}
	return nil
}

type providerInfo struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func (a *App) providerList() []providerInfo {
	out := []providerInfo{}
	for _, p := range a.cfg.LoginProviders {
		out = append(out, providerInfo{p.ID(), p.Name()})
	}
	return out
}

// oidcStart sends the browser to the provider. The state, PKCE verifier and next URL wait in a short cookie.
func (a *App) oidcStart(w http.ResponseWriter, r *http.Request) {
	p := a.provider(r.PathValue("provider"))
	if p == nil {
		http.NotFound(w, r)
		return
	}
	state, verifier := accounts.NewOIDCSecret(), accounts.NewOIDCSecret()
	to, err := p.AuthURL(r.Context(), state, verifier)
	if err != nil {
		a.log.Error("oidc start", "err", err)
		http.Error(w, "The login provider is not reachable. Try again later.", http.StatusBadGateway)
		return
	}
	val := url.Values{"s": {state}, "v": {verifier}, "n": {safeNext(r.URL.Query().Get("next"))}}
	http.SetCookie(w, &http.Cookie{
		Name: oidcCookie, Value: val.Encode(), Path: "/login/oidc", MaxAge: 600,
		HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: strings.HasPrefix(a.cfg.BaseURL, "https://"),
	})
	http.Redirect(w, r, to, http.StatusFound)
}

func (a *App) oidcCallback(w http.ResponseWriter, r *http.Request) {
	p := a.provider(r.PathValue("provider"))
	if p == nil {
		http.NotFound(w, r)
		return
	}
	fail := func(code string) {
		http.Redirect(w, r, "/login?error="+code, http.StatusFound)
	}
	c, err := r.Cookie(oidcCookie)
	http.SetCookie(w, &http.Cookie{Name: oidcCookie, Value: "", Path: "/login/oidc", Expires: time.Unix(0, 0), HttpOnly: true})
	if err != nil {
		fail("expired")
		return
	}
	saved, _ := url.ParseQuery(c.Value)
	q := r.URL.Query()
	if q.Get("error") != "" {
		fail("refused")
		return
	}
	if saved.Get("s") == "" || q.Get("state") != saved.Get("s") {
		fail("state")
		return
	}
	claims, err := p.Exchange(r.Context(), q.Get("code"), saved.Get("v"))
	if err != nil {
		a.log.Warn("oidc exchange", "err", err)
		fail("exchange")
		return
	}
	// A company's own login server decides who gets in. Public providers follow the sign-up setting.
	canCreate := p.OwnSignups()
	if !canCreate {
		canCreate, _ = accounts.SignupAllowed(r.Context(), a.db, a.cfg.OpenSignup)
	}
	u, err := accounts.LoginOIDC(r.Context(), a.db, strings.TrimRight(p.Issuer(), "/"), claims, canCreate)
	if errors.Is(err, accounts.ErrSignupClosed) {
		fail("closed")
		return
	}
	if err != nil {
		a.log.Error("oidc login", "err", err)
		fail("account")
		return
	}
	if err := a.setSession(w, r, u.ID); err != nil {
		fail("session")
		return
	}
	http.Redirect(w, r, safeNext(saved.Get("n")), http.StatusFound)
}
