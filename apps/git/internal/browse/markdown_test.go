package browse

import (
	"strings"
	"testing"
)

func TestRenderCommentEscapesHTML(t *testing.T) {
	cases := map[string]string{
		"hi <b onclick=x>x</b> **y**":  "hi &lt;b onclick=x&gt;x&lt;/b&gt; <strong>y</strong>",
		"[a](javascript:alert(1))":     `<a href="">a</a>`,
		"<img src=x onerror=alert(1)>": "&lt;img src=x onerror=alert(1)&gt;",
		"line one\nline two":           "line one<br>\nline two",
	}
	for in, want := range cases {
		if got := RenderComment(in); !strings.Contains(got, want) {
			t.Errorf("RenderComment(%q) = %q, want it to contain %q", in, got, want)
		}
	}
}
