package gitcmd

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"
)

// Output runs git in a bare repo and returns stdout. Reads time out after 10 seconds.
func Output(ctx context.Context, repoDir string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	cmd := Command(ctx, repoDir, args...)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("git %s: %w: %s", args[0], err, strings.TrimSpace(stderr.String()))
	}
	return stdout.Bytes(), nil
}

// Exec runs a git command with extra env and stdin, for writes and network fetches. It returns stdout.
func Exec(ctx context.Context, repoDir string, timeout time.Duration, env []string, stdin string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := Command(ctx, repoDir, args...)
	cmd.Env = append(cmd.Env, env...)
	if stdin != "" {
		cmd.Stdin = strings.NewReader(stdin)
	}
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return stdout.Bytes(), fmt.Errorf("git %s: %w: %s", args[0], err, strings.TrimSpace(stderr.String()))
	}
	return stdout.Bytes(), nil
}

// ConfigEnv passes config through the environment. Unlike -c, the values do not show in the process list.
func ConfigEnv(pairs ...string) []string {
	env := []string{fmt.Sprintf("GIT_CONFIG_COUNT=%d", len(pairs)/2)}
	for i := 0; i+1 < len(pairs); i += 2 {
		env = append(env, fmt.Sprintf("GIT_CONFIG_KEY_%d=%s", i/2, pairs[i]), fmt.Sprintf("GIT_CONFIG_VALUE_%d=%s", i/2, pairs[i+1]))
	}
	return env
}

// Command builds a git command with a clean environment, so the server's user config does not leak into repos.
func Command(ctx context.Context, repoDir string, args ...string) *exec.Cmd {
	full := append([]string{"-c", "core.quotepath=false", "-c", "safe.directory=*"}, args...)
	cmd := exec.CommandContext(ctx, "git", full...)
	cmd.Dir = repoDir
	// GIT_DIR is relative to cmd.Dir, so "." works for both relative and absolute data folders.
	cmd.Env = append(baseEnv(), "GIT_DIR=.")
	return cmd
}

func baseEnv() []string {
	env := []string{
		"PATH=" + os.Getenv("PATH"),
		"HOME=" + os.TempDir(),
		"GIT_CONFIG_NOSYSTEM=1",
		"GIT_CONFIG_GLOBAL=/dev/null",
		"GIT_TERMINAL_PROMPT=0",
		"LANG=C.UTF-8",
	}
	// A private CA for imports and mirrors, like an in-house GitLab. Git reads it from this variable.
	if ca := os.Getenv("GIT_SSL_CAINFO"); ca != "" {
		env = append(env, "GIT_SSL_CAINFO="+ca)
	}
	return env
}

func InitBare(ctx context.Context, repoDir string) error {
	cmd := exec.CommandContext(ctx, "git", "init", "--bare", "--quiet", "--initial-branch=main", repoDir)
	cmd.Env = baseEnv()
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("git init: %w: %s", err, out)
	}
	return nil
}

func IsNotFound(err error) bool {
	if err == nil {
		return false
	}
	var exitErr *exec.ExitError
	if !errors.As(err, &exitErr) {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "Not a valid object name") ||
		strings.Contains(msg, "does not exist") ||
		strings.Contains(msg, "bad revision") ||
		strings.Contains(msg, "unknown revision") ||
		strings.Contains(msg, "not a tree object") ||
		strings.Contains(msg, "no such path")
}
