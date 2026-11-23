package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"plaingit/internal/accounts"
	"plaingit/internal/events"
	"plaingit/internal/gittransport"
	"plaingit/internal/integrations"
	"plaingit/internal/mirrors"
	"plaingit/internal/pipelines"
	"plaingit/internal/platform/db"
	"plaingit/internal/web"
	"plaingit/internal/webhooks"

	"github.com/gliderlabs/ssh"
)

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	if len(os.Args) > 1 && (os.Args[1] == "-h" || os.Args[1] == "--help" || os.Args[1] == "help") {
		fmt.Println("Usage:\n  plaingit serve [flags]\n  plaingit user create --username NAME --email EMAIL --password PASS [--data DIR]\n  plaingit token create --username NAME [--name NAME] [--data DIR]\nAdd -h to a command for its flags.")
		return
	}
	args := os.Args[1:]
	run := serve
	if len(args) >= 2 && args[0] == "user" && args[1] == "create" {
		args, run = args[2:], createUser
	} else if len(args) >= 2 && args[0] == "token" && args[1] == "create" {
		args, run = args[2:], createToken
	} else if len(args) > 0 && args[0] == "serve" {
		args = args[1:]
	}
	if err := run(args); err != nil {
		slog.Error("fatal", "err", err)
		os.Exit(1)
	}
}

// createUser adds an account from the command line. With closed signup, this is how an admin adds people.
func createUser(args []string) error {
	fs := flag.NewFlagSet("user create", flag.ExitOnError)
	dataDir := fs.String("data", env("PLAINGIT_DATA", "./data"), "data folder")
	username := fs.String("username", "", "username")
	email := fs.String("email", "", "email")
	password := fs.String("password", "", "password, at least 8 characters")
	fs.Parse(args)
	if err := os.MkdirAll(filepath.Join(*dataDir, "repos"), 0o755); err != nil {
		return err
	}
	conn, err := db.Open(*dataDir)
	if err != nil {
		return err
	}
	defer conn.Close()
	u, err := accounts.CreateUser(context.Background(), conn, accounts.SignupInput{Username: *username, Email: *email, Password: *password})
	if err != nil {
		return err
	}
	fmt.Printf("Created user %s (admin: %v)\n", u.Username, u.IsAdmin)
	return nil
}

// createToken makes an access token for a user and prints only the token, so scripts can read it.
func createToken(args []string) error {
	fs := flag.NewFlagSet("token create", flag.ExitOnError)
	dataDir := fs.String("data", env("PLAINGIT_DATA", "./data"), "data folder")
	username := fs.String("username", "", "username")
	name := fs.String("name", "cli", "token name")
	fs.Parse(args)
	conn, err := db.Open(*dataDir)
	if err != nil {
		return err
	}
	defer conn.Close()
	u, err := accounts.UserByUsername(context.Background(), conn, *username)
	if err != nil {
		return fmt.Errorf("no user %q", *username)
	}
	token, err := accounts.CreateToken(context.Background(), conn, u.ID, *name)
	if err != nil {
		return err
	}
	fmt.Println(token)
	return nil
}

// pgitPath picks the pgit binary to offer: the flag, else a "pgit" file next to the server binary.
func pgitPath(flagValue string) string {
	if flagValue != "" {
		return flagValue
	}
	exe, err := os.Executable()
	if err != nil {
		return ""
	}
	p := filepath.Join(filepath.Dir(exe), "pgit")
	if _, err := os.Stat(p); err != nil {
		return ""
	}
	return p
}

func serve(args []string) error {
	fs := flag.NewFlagSet("serve", flag.ExitOnError)
	dataDir := fs.String("data", env("PLAINGIT_DATA", "./data"), "data folder: database, repos and SSH host key")
	httpAddr := fs.String("http", env("PLAINGIT_HTTP", ":3000"), "HTTP listen address")
	sshAddr := fs.String("ssh", env("PLAINGIT_SSH", ":2222"), "SSH listen address, empty to turn SSH off")
	baseURL := fs.String("url", env("PLAINGIT_URL", "http://localhost:3000"), "public URL of the web UI")
	sshPublicPort := fs.Int("ssh-port", 0, "SSH port shown in clone URLs (default: the listen port)")
	openSignup := fs.Bool("open-signup", env("PLAINGIT_OPEN_SIGNUP", "") == "1", "let anyone sign up (the first user can always sign up)")
	name := fs.String("name", env("PLAINGIT_NAME", "PlainGit"), "instance name in the page title")
	devAssets := fs.String("dev-assets", env("PLAINGIT_DEV_ASSETS", ""), "serve the frontend from this folder instead of the binary")
	mirrorInterval := fs.Duration("mirror-interval", 10*time.Minute, "how often mirrors fetch from their source")
	oidcIssuer := fs.String("oidc-issuer", env("PLAINGIT_OIDC_ISSUER", ""), "OIDC issuer URL; empty turns OIDC login off")
	oidcClientID := fs.String("oidc-client-id", env("PLAINGIT_OIDC_CLIENT_ID", ""), "OIDC client ID")
	oidcClientSecret := fs.String("oidc-client-secret", env("PLAINGIT_OIDC_CLIENT_SECRET", ""), "OIDC client secret")
	oidcName := fs.String("oidc-name", env("PLAINGIT_OIDC_NAME", "SSO"), "provider name on the login button")
	googleID := fs.String("google-client-id", env("PLAINGIT_GOOGLE_CLIENT_ID", ""), "Google OAuth client ID; turns on Continue with Google")
	googleSecret := fs.String("google-client-secret", env("PLAINGIT_GOOGLE_CLIENT_SECRET", ""), "Google OAuth client secret")
	protonID := fs.String("proton-client-id", env("PLAINGIT_PROTON_CLIENT_ID", ""), "SimpleLogin app ID; turns on Continue with Proton")
	protonSecret := fs.String("proton-client-secret", env("PLAINGIT_PROTON_CLIENT_SECRET", ""), "SimpleLogin app secret")
	pgitBinary := fs.String("pgit-binary", env("PLAINGIT_PGIT_BINARY", ""), "pgit CLI binary to offer for download; default: a pgit file next to this binary")
	sourceURL := fs.String("source-url", env("PLAINGIT_SOURCE_URL", ""), "git URL of the source code, shown on the landing page for self-hosting")
	githubAPI := fs.String("github-api-url", env("PLAINGIT_GITHUB_API_URL", ""), "GitHub API address for the GitHub integration (default: https://api.github.com)")
	fs.Parse(args)
	integrations.SetGitHubAPI(*githubAPI)

	if _, err := exec.LookPath("git"); err != nil {
		return errors.New("git is not installed. Install git 2.40 or newer")
	}
	abs, err := filepath.Abs(*dataDir)
	if err != nil {
		return err
	}
	*dataDir = abs
	if err := os.MkdirAll(filepath.Join(*dataDir, "repos"), 0o755); err != nil {
		return err
	}
	conn, err := db.Open(*dataDir)
	if err != nil {
		return err
	}
	defer conn.Close()

	u, err := url.Parse(*baseURL)
	if err != nil || u.Host == "" {
		return fmt.Errorf("invalid --url %q", *baseURL)
	}
	sshPort := *sshPublicPort
	if sshPort == 0 && *sshAddr != "" {
		_, p, _ := net.SplitHostPort(*sshAddr)
		sshPort, _ = strconv.Atoi(p)
	}

	callback := func(id string) string { return strings.TrimRight(*baseURL, "/") + "/login/oidc/" + id + "/callback" }
	var providers []*accounts.OIDC
	if *googleID != "" {
		providers = append(providers, accounts.NewOIDC(accounts.OIDCConfig{ID: "google", Name: "Google", Issuer: "https://accounts.google.com",
			ClientID: *googleID, ClientSecret: *googleSecret, RedirectURL: callback("google")}))
	}
	// Proton has no login for other apps. SimpleLogin, a Proton service, does, and its users sign in with Proton.
	if *protonID != "" {
		providers = append(providers, accounts.NewOIDC(accounts.OIDCConfig{ID: "proton", Name: "Proton", Issuer: "https://app.simplelogin.io",
			ClientID: *protonID, ClientSecret: *protonSecret, RedirectURL: callback("proton")}))
	}
	if *oidcIssuer != "" {
		if *oidcClientID == "" {
			return errors.New("--oidc-client-id is required with --oidc-issuer")
		}
		providers = append(providers, accounts.NewOIDC(accounts.OIDCConfig{ID: "sso", Name: *oidcName, Issuer: *oidcIssuer,
			ClientID: *oidcClientID, ClientSecret: *oidcClientSecret, RedirectURL: callback("sso"), OwnSignups: true}))
	}

	pipes := pipelines.New(conn, *dataDir, *baseURL)
	dispatch := events.New(conn, *baseURL, pipes)
	loopCtx, stopLoop := context.WithCancel(context.Background())
	defer stopLoop()
	go mirrors.Loop(loopCtx, conn, *dataDir, *mirrorInterval, dispatch.Push)
	handler := web.NewHandler(conn, web.Config{
		DataDir: *dataDir, BaseURL: *baseURL, SSHHost: u.Hostname(), SSHPort: sshPort,
		OpenSignup: *openSignup, InstanceName: *name, DevAssets: *devAssets, LoginProviders: providers, SourceURL: *sourceURL,
		Pipelines: pipes, Events: dispatch, PgitPath: pgitPath(*pgitBinary),
	})
	go pipes.SweepLoop(loopCtx)
	httpSrv := &http.Server{Addr: *httpAddr, Handler: handler, ReadHeaderTimeout: 10 * time.Second}

	var sshSrv *ssh.Server
	if *sshAddr != "" {
		sshSrv, err = gittransport.NewSSHServer(gittransport.Deps{DB: conn, DataDir: *dataDir, OnPush: dispatch.Push}, *sshAddr)
		if err != nil {
			return err
		}
	}

	errs := make(chan error, 2)
	go func() {
		slog.Info("http listening", "addr", *httpAddr, "url", *baseURL)
		errs <- httpSrv.ListenAndServe()
	}()
	if sshSrv != nil {
		go func() {
			slog.Info("ssh listening", "addr", *sshAddr)
			errs <- sshSrv.ListenAndServe()
		}()
	}

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	select {
	case err := <-errs:
		return err
	case <-stop:
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	stopLoop()
	if sshSrv != nil {
		sshSrv.Shutdown(ctx)
	}
	err = httpSrv.Shutdown(ctx)
	webhooks.Wait()
	return err
}
