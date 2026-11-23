package browse

import (
	"bytes"
	"context"
	"mime"
	"path"
	"strconv"
	"strings"
	"unicode/utf8"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

// Files above this size get a raw link instead of a preview.
const maxPreviewBytes = 1 << 20

type Blob struct {
	Path     string   `json:"path"`
	Size     int64    `json:"size"`
	Kind     string   `json:"kind"` // "text", "image", "binary" or "large"
	Lines    []string `json:"lines,omitempty"`
	Markdown string   `json:"markdown,omitempty"`
}

func blobSize(ctx context.Context, dir, commit, p string) (int64, error) {
	out, err := gitcmd.Output(ctx, dir, "cat-file", "-s", commit+":"+p)
	if err != nil {
		return 0, httpx.NotFound()
	}
	return strconv.ParseInt(strings.TrimSpace(string(out)), 10, 64)
}

func RawBlob(ctx context.Context, dir, commit, p string) ([]byte, error) {
	out, err := gitcmd.Output(ctx, dir, "cat-file", "blob", commit+":"+p)
	if err != nil {
		return nil, httpx.NotFound()
	}
	return out, nil
}

func IsImage(p string) bool {
	switch strings.ToLower(path.Ext(p)) {
	case ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".svg":
		return true
	}
	return false
}

func looksBinary(b []byte) bool {
	head := b[:min(len(b), 8000)]
	return bytes.IndexByte(head, 0) >= 0 || !utf8.Valid(head[:max(0, len(head)-4)])
}

func ReadBlob(ctx context.Context, dir, commit, p string) (*Blob, error) {
	size, err := blobSize(ctx, dir, commit, p)
	if err != nil {
		return nil, err
	}
	b := &Blob{Path: p, Size: size}
	if IsImage(p) {
		b.Kind = "image"
		return b, nil
	}
	if size > maxPreviewBytes {
		b.Kind = "large"
		return b, nil
	}
	data, err := RawBlob(ctx, dir, commit, p)
	if err != nil {
		return nil, err
	}
	if looksBinary(data) {
		b.Kind = "binary"
		return b, nil
	}
	b.Kind = "text"
	b.Lines = HighlightLines(path.Base(p), string(data))
	if isMarkdown(p) {
		b.Markdown = RenderMarkdown(data)
	}
	return b, nil
}

func ContentType(p string, data []byte) string {
	if IsImage(p) {
		if t := mime.TypeByExtension(path.Ext(p)); t != "" {
			return t
		}
	}
	if looksBinary(data) {
		return "application/octet-stream"
	}
	return "text/plain; charset=utf-8"
}
