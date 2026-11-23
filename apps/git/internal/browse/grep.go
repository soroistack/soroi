package browse

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"os/exec"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"plaingit/internal/platform/gitcmd"
)

// Match is one line that a code search found.
type Match struct {
	Path string `json:"path"`
	Line int    `json:"line"`
	Text string `json:"text"`
}

const (
	maxGrepMatches = 100
	maxGrepPerFile = 5
	maxGrepLine    = 300
)

// Grep finds lines that contain query at the commit. It ignores case and binary files.
// It stops reading after maxGrepMatches lines, so a common word stays cheap.
func Grep(ctx context.Context, dir, commit, query string) ([]Match, error) {
	if strings.TrimSpace(query) == "" {
		return []Match{}, nil
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	// -z puts NUL after the path and the line number, so paths with colons parse safely.
	// -e keeps a query like "-v" from being read as an option.
	cmd := gitcmd.Command(ctx, dir, "grep", "-n", "-I", "-z", "--no-color", "--fixed-strings", "--ignore-case",
		"--max-count="+strconv.Itoa(maxGrepPerFile), "-e", query, "--end-of-options", commit, "--")
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	matches := []Match{}
	prefix := commit + ":"
	sc := bufio.NewScanner(out)
	sc.Buffer(make([]byte, 64*1024), 1024*1024)
	for sc.Scan() && len(matches) < maxGrepMatches {
		parts := strings.SplitN(sc.Text(), "\x00", 3)
		if len(parts) != 3 {
			continue
		}
		line, err := strconv.Atoi(parts[1])
		if err != nil {
			continue
		}
		matches = append(matches, Match{Path: strings.TrimPrefix(parts[0], prefix), Line: line, Text: cutLine(parts[2])})
	}
	full := len(matches) >= maxGrepMatches
	scanErr := sc.Err()
	if full || scanErr != nil {
		cancel()
	}
	err = cmd.Wait()
	if scanErr != nil {
		return nil, scanErr
	}
	// git grep exits with 1 when nothing matches. A full result ends with a killed process.
	var exitErr *exec.ExitError
	if err != nil && !full && !(errors.As(err, &exitErr) && exitErr.ExitCode() == 1 && stderr.Len() == 0) {
		return nil, errors.New("git grep: " + strings.TrimSpace(stderr.String()))
	}
	return matches, nil
}

func cutLine(s string) string {
	s = strings.TrimRight(s, "\r")
	if len(s) <= maxGrepLine {
		return s
	}
	n := maxGrepLine
	for n > 0 && !utf8.RuneStart(s[n]) {
		n--
	}
	return s[:n]
}
