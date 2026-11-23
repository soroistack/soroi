package gittransport

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"plaingit/internal/accounts"
	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"

	"github.com/anmitsu/go-shlex"
	"github.com/gliderlabs/ssh"
	gossh "golang.org/x/crypto/ssh"
)

const viewerCtxKey = "plaingit-viewer"

func NewSSHServer(d Deps, addr string) (*ssh.Server, error) {
	signer, err := loadHostKey(d.DataDir)
	if err != nil {
		return nil, err
	}
	srv := &ssh.Server{
		Addr: addr,
		PublicKeyHandler: func(ctx ssh.Context, key ssh.PublicKey) bool {
			u, err := accounts.UserBySSHKey(ctx, d.DB, key)
			if err != nil {
				return false
			}
			ctx.SetValue(viewerCtxKey, accounts.ViewerOf(u))
			return true
		},
		Handler: func(s ssh.Session) {
			s.Exit(handleSession(d, s))
		},
	}
	srv.AddHostKey(signer)
	return srv, nil
}

// handleSession runs one git command. It returns the exit code for the client.
func handleSession(d Deps, s ssh.Session) int {
	viewer, _ := s.Context().Value(viewerCtxKey).(*httpx.Viewer)
	args, err := shlex.Split(s.RawCommand(), true)
	if err != nil || len(args) != 2 {
		fmt.Fprintf(s.Stderr(), "Hi %s! You are logged in, but PlainGit has no shell access.\n", viewer.Username)
		return 1
	}
	service := args[0]
	if !serviceAllowed(service) {
		fmt.Fprintf(s.Stderr(), "Unsupported command: %s\n", service)
		return 1
	}
	parts := strings.Split(strings.Trim(args[1], "/"), "/")
	if len(parts) != 2 {
		fmt.Fprintln(s.Stderr(), "Repository path must look like owner/repo.git")
		return 1
	}
	repo, role, err := repos.Find(s.Context(), d.DB, d.DataDir, viewer, parts[0], strings.TrimSuffix(parts[1], ".git"))
	if err != nil {
		fmt.Fprintln(s.Stderr(), "Repository not found")
		return 1
	}
	if service == "git-receive-pack" && role < repos.RoleWrite {
		fmt.Fprintln(s.Stderr(), "You do not have write access to this repository")
		return 1
	}
	if service == "git-receive-pack" && repo.IsMirror() {
		fmt.Fprintln(s.Stderr(), mirrorPushMessage)
		return 1
	}
	var before map[string]string
	if service == "git-receive-pack" {
		before = repos.SnapshotRefs(s.Context(), repo.Dir)
	}

	cmd := gitcmd.Command(s.Context(), repo.Dir, strings.TrimPrefix(service, "git-"), ".")
	for _, env := range s.Environ() {
		if strings.HasPrefix(env, "GIT_PROTOCOL=") {
			cmd.Env = append(cmd.Env, env)
		}
	}
	cmd.Stdout = s
	cmd.Stderr = s.Stderr()
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return 1
	}
	if err := cmd.Start(); err != nil {
		slog.Error("ssh git start", "err", err)
		return 1
	}
	go func() {
		io.Copy(stdin, s)
		stdin.Close()
	}()
	err = cmd.Wait()
	if service == "git-receive-pack" {
		d.afterPush(repo, viewer, before)
	}
	var exitErr *exec.ExitError
	if errors.As(err, &exitErr) {
		return exitErr.ExitCode()
	}
	if err != nil {
		return 1
	}
	return 0
}

// loadHostKey keeps one host key in the data folder. A new key would make every client warn about a changed host.
func loadHostKey(dataDir string) (gossh.Signer, error) {
	path := filepath.Join(dataDir, "ssh_host_ed25519_key")
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		_, priv, err := ed25519.GenerateKey(rand.Reader)
		if err != nil {
			return nil, err
		}
		block, err := gossh.MarshalPrivateKey(priv, "plaingit host key")
		if err != nil {
			return nil, err
		}
		data = pem.EncodeToMemory(block)
		if err := os.WriteFile(path, data, 0o600); err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}
	return gossh.ParsePrivateKey(data)
}
