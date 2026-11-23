package browse

import (
	"html"
	"strings"

	"github.com/alecthomas/chroma/v2"
	"github.com/alecthomas/chroma/v2/lexers"
)

// Files above this size show as plain text. Highlighting them costs more than the 100 ms page budget.
const maxHighlightBytes = 256 * 1024

// HighlightLines returns one HTML string per source line. Tokens get short chroma class names, so the theme lives in CSS.
func HighlightLines(filename, source string) []string {
	lexer := lexers.Match(filename)
	if lexer == nil || len(source) > maxHighlightBytes {
		return plainLines(source)
	}
	lexer = chroma.Coalesce(lexer)
	it, err := lexer.Tokenise(nil, source)
	if err != nil {
		return plainLines(source)
	}
	var lines []string
	var cur strings.Builder
	for tok := it(); tok != chroma.EOF; tok = it() {
		class := chroma.StandardTypes[tok.Type]
		parts := strings.Split(tok.Value, "\n")
		for i, part := range parts {
			if i > 0 {
				lines = append(lines, cur.String())
				cur.Reset()
			}
			if part == "" {
				continue
			}
			if class == "" {
				cur.WriteString(html.EscapeString(part))
			} else {
				cur.WriteString(`<span class="` + class + `">` + html.EscapeString(part) + `</span>`)
			}
		}
	}
	if cur.Len() > 0 {
		lines = append(lines, cur.String())
	}
	return lines
}

func plainLines(source string) []string {
	lines := strings.Split(strings.TrimSuffix(source, "\n"), "\n")
	for i, l := range lines {
		lines[i] = html.EscapeString(l)
	}
	return lines
}
