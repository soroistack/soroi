package browse

import (
	"bytes"
	"context"
	"path"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/renderer"
	"github.com/yuin/goldmark/renderer/html"
	"github.com/yuin/goldmark/util"
)

// Raw HTML in markdown stays escaped. goldmark drops it unless WithUnsafe is set.
var markdown = goldmark.New(
	goldmark.WithExtensions(extension.GFM),
	goldmark.WithParserOptions(parser.WithAutoHeadingID()),
)

// commentMarkdown renders MR text like GitHub comments: a newline is a line break. Headings get no
// id, so a comment cannot take an id that the page uses.
var commentMarkdown = goldmark.New(
	goldmark.WithExtensions(extension.GFM),
	goldmark.WithRendererOptions(html.WithHardWraps(), renderer.WithNodeRenderers(util.Prioritized(escapeHTML{}, 100))),
)

func RenderComment(src string) string {
	var buf bytes.Buffer
	if err := commentMarkdown.Convert([]byte(src), &buf); err != nil {
		return ""
	}
	return buf.String()
}

func isMarkdown(p string) bool {
	ext := strings.ToLower(path.Ext(p))
	return ext == ".md" || ext == ".markdown"
}

func RenderMarkdown(src []byte) string {
	var buf bytes.Buffer
	if err := markdown.Convert(src, &buf); err != nil {
		return ""
	}
	return buf.String()
}

type Readme struct {
	Path string `json:"path"`
	HTML string `json:"html,omitempty"`
	Text string `json:"text,omitempty"`
}

// FindReadme picks README.md first, then any README file in the directory.
func FindReadme(ctx context.Context, dir, commit string, entries []TreeEntry) *Readme {
	var pick *TreeEntry
	for i, e := range entries {
		if e.Kind != "file" || e.Size > maxPreviewBytes {
			continue
		}
		lower := strings.ToLower(e.Name)
		if lower == "readme.md" {
			pick = &entries[i]
			break
		}
		if pick == nil && strings.HasPrefix(lower, "readme") {
			pick = &entries[i]
		}
	}
	if pick == nil {
		return nil
	}
	data, err := RawBlob(ctx, dir, commit, pick.Path)
	if err != nil || looksBinary(data) {
		return nil
	}
	if isMarkdown(pick.Path) {
		return &Readme{Path: pick.Path, HTML: RenderMarkdown(data)}
	}
	return &Readme{Path: pick.Path, Text: string(data)}
}
