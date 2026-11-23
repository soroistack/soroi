package browse

import (
	"bufio"
	"bytes"
	"context"
	"regexp"
	"strconv"
	"strings"

	"plaingit/internal/platform/gitcmd"
)

// Limits keep a huge commit from blowing the page budget. The page says when a diff is cut.
const (
	maxDiffFiles     = 300
	maxDiffLines     = 20000
	maxFileDiffLines = 3000
)

type DiffLine struct {
	Kind string `json:"k"` // " ", "+", "-"
	Old  int    `json:"o,omitempty"`
	New  int    `json:"n,omitempty"`
	Text string `json:"t"`
}

type Hunk struct {
	Header string     `json:"header"`
	Lines  []DiffLine `json:"lines"`
}

type FileDiff struct {
	OldPath   string `json:"oldPath"`
	NewPath   string `json:"newPath"`
	Status    string `json:"status"` // "added", "deleted", "modified", "renamed"
	Binary    bool   `json:"binary,omitempty"`
	Additions int    `json:"additions"`
	Deletions int    `json:"deletions"`
	Truncated bool   `json:"truncated,omitempty"`
	Hunks     []Hunk `json:"hunks"`
}

type Diff struct {
	Files     []FileDiff `json:"files"`
	Truncated bool       `json:"truncated,omitempty"`
}

// CommitDiff shows a commit against its first parent. A root commit shows every file as added.
func CommitDiff(ctx context.Context, dir, sha string) (*Diff, error) {
	out, err := gitcmd.Output(ctx, dir, "diff-tree", "-p", "-M", "--root", "--diff-merges=first-parent", "--no-commit-id",
		"--no-color", "--src-prefix=a/", "--dst-prefix=b/", "--end-of-options", sha)
	if err != nil {
		return nil, err
	}
	return ParseDiff(out), nil
}

var hunkHeader = regexp.MustCompile(`^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@`)

func ParseDiff(out []byte) *Diff {
	d := &Diff{Files: []FileDiff{}}
	var file *FileDiff
	var hunk *Hunk
	oldNo, newNo, total := 0, 0, 0
	fileLines := 0

	flush := func() {
		if file == nil {
			return
		}
		if hunk != nil {
			file.Hunks = append(file.Hunks, *hunk)
			hunk = nil
		}
		if file.Status == "" {
			file.Status = "modified"
		}
		d.Files = append(d.Files, *file)
		file = nil
	}

	sc := bufio.NewScanner(bytes.NewReader(out))
	sc.Buffer(make([]byte, 1<<20), 16<<20)
	for sc.Scan() {
		line := sc.Text()
		if strings.HasPrefix(line, "diff --git ") {
			flush()
			if len(d.Files) >= maxDiffFiles {
				d.Truncated = true
				break
			}
			a, b := splitGitHeader(strings.TrimPrefix(line, "diff --git "))
			file = &FileDiff{OldPath: a, NewPath: b, Hunks: []Hunk{}}
			fileLines = 0
			continue
		}
		if file == nil {
			continue
		}
		if hunk == nil {
			switch {
			case strings.HasPrefix(line, "new file mode"):
				file.Status = "added"
			case strings.HasPrefix(line, "deleted file mode"):
				file.Status = "deleted"
			case strings.HasPrefix(line, "rename from "):
				file.OldPath, file.Status = strings.TrimPrefix(line, "rename from "), "renamed"
			case strings.HasPrefix(line, "rename to "):
				file.NewPath = strings.TrimPrefix(line, "rename to ")
			case strings.HasPrefix(line, "Binary files "):
				file.Binary = true
			}
		}
		if m := hunkHeader.FindStringSubmatch(line); m != nil {
			if hunk != nil {
				file.Hunks = append(file.Hunks, *hunk)
			}
			oldNo, _ = strconv.Atoi(m[1])
			newNo, _ = strconv.Atoi(m[2])
			hunk = &Hunk{Header: line}
			continue
		}
		if hunk == nil || strings.HasPrefix(line, `\`) {
			continue
		}
		kind := " "
		if line != "" {
			kind = line[:1]
		}
		text := ""
		if len(line) > 0 {
			text = line[1:]
		}
		switch kind {
		case "+":
			file.Additions++
		case "-":
			file.Deletions++
		}
		if fileLines >= maxFileDiffLines || total >= maxDiffLines {
			file.Truncated = true
			if total >= maxDiffLines {
				d.Truncated = true
			}
			continue
		}
		dl := DiffLine{Kind: kind, Text: text}
		switch kind {
		case "+":
			dl.New = newNo
			newNo++
		case "-":
			dl.Old = oldNo
			oldNo++
		default:
			dl.Old, dl.New = oldNo, newNo
			oldNo++
			newNo++
		}
		hunk.Lines = append(hunk.Lines, dl)
		fileLines++
		total++
	}
	flush()
	return d
}

// splitGitHeader reads "a/x b/x". Paths with spaces are split in the middle, because both halves are equal unless renamed.
func splitGitHeader(s string) (string, string) {
	s = strings.ReplaceAll(s, `"`, "")
	if i := strings.Index(s, " b/"); i >= 0 && strings.Count(s, " b/") == 1 {
		return strings.TrimPrefix(s[:i], "a/"), s[i+3:]
	}
	half := len(s) / 2
	return strings.TrimPrefix(s[:half], "a/"), strings.TrimPrefix(s[half+1:], "b/")
}

// RangeDiff shows what head adds on top of base, like a merge request's changes.
func RangeDiff(ctx context.Context, dir, base, head string) (*Diff, error) {
	out, err := gitcmd.Output(ctx, dir, "diff", "-M", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", "--end-of-options", base, head)
	if err != nil {
		return nil, err
	}
	return ParseDiff(out), nil
}
