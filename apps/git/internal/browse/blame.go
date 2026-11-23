package browse

import (
	"bufio"
	"bytes"
	"context"
	"path"
	"strconv"
	"strings"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

// BlameChunk is a run of lines that come from one commit.
type BlameChunk struct {
	SHA        string   `json:"sha"`
	Author     string   `json:"author"`
	AuthorDate int64    `json:"authorDate"`
	Subject    string   `json:"subject"`
	StartLine  int      `json:"startLine"`
	Lines      []string `json:"lines"`
}

func Blame(ctx context.Context, dir, commit, p string) ([]BlameChunk, error) {
	size, err := blobSize(ctx, dir, commit, p)
	if err != nil {
		return nil, err
	}
	if size > maxPreviewBytes {
		return nil, httpx.BadRequest("This file is too large to blame")
	}
	out, err := gitcmd.Output(ctx, dir, "blame", "--porcelain", commit, "--", p)
	if err != nil {
		return nil, httpx.NotFound()
	}

	type meta struct {
		author  string
		date    int64
		subject string
	}
	metas := map[string]*meta{}
	var shas []string
	var raw []string

	sc := bufio.NewScanner(bytes.NewReader(out))
	sc.Buffer(make([]byte, 1<<20), 16<<20)
	var cur string
	for sc.Scan() {
		line := sc.Text()
		if strings.HasPrefix(line, "\t") {
			shas = append(shas, cur)
			raw = append(raw, line[1:])
			continue
		}
		f := strings.SplitN(line, " ", 2)
		if len(f[0]) == 40 && len(f) == 2 && isHex(f[0]) {
			cur = f[0]
			if metas[cur] == nil {
				metas[cur] = &meta{}
			}
			continue
		}
		m := metas[cur]
		if m == nil || len(f) < 2 {
			continue
		}
		switch f[0] {
		case "author":
			m.author = f[1]
		case "author-time":
			m.date, _ = strconv.ParseInt(f[1], 10, 64)
		case "summary":
			m.subject = f[1]
		}
	}

	highlighted := HighlightLines(path.Base(p), strings.Join(raw, "\n"))
	chunks := []BlameChunk{}
	for i, sha := range shas {
		text := ""
		if i < len(highlighted) {
			text = highlighted[i]
		}
		if n := len(chunks); n > 0 && chunks[n-1].SHA == sha {
			chunks[n-1].Lines = append(chunks[n-1].Lines, text)
			continue
		}
		m := metas[sha]
		chunks = append(chunks, BlameChunk{SHA: sha, Author: m.author, AuthorDate: m.date, Subject: m.subject, StartLine: i + 1, Lines: []string{text}})
	}
	return chunks, nil
}

func isHex(s string) bool {
	for _, c := range s {
		if !(c >= '0' && c <= '9' || c >= 'a' && c <= 'f') {
			return false
		}
	}
	return true
}
