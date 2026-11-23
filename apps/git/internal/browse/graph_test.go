package browse_test

import (
	"context"
	"fmt"
	"testing"

	"plaingit/internal/browse"
)

func commit(sha string, parents ...string) browse.Commit {
	return browse.Commit{SHA: sha, Parents: parents}
}

func cols(rows []browse.GraphRow) []int {
	out := make([]int, len(rows))
	for i, r := range rows {
		out[i] = r.Col
	}
	return out
}

func hasLine(r browse.GraphRow, x1, y1, x2, y2 int) bool {
	for _, l := range r.Lines {
		if l.X1 == x1 && l.Y1 == y1 && l.X2 == x2 && l.Y2 == y2 {
			return true
		}
	}
	return false
}

func TestLayoutBranchAndMerge(t *testing.T) {
	rows := browse.Layout([]browse.Commit{
		commit("m", "c", "f"),
		commit("f", "b"),
		commit("c", "b"),
		commit("b", "a"),
		commit("a"),
	}, "")
	if got := fmt.Sprint(cols(rows)); got != "[0 1 0 0 0]" {
		t.Fatalf("cols %s", got)
	}
	m, f, c, b, a := rows[0], rows[1], rows[2], rows[3], rows[4]
	if !hasLine(m, 0, 1, 0, 2) || !hasLine(m, 0, 1, 1, 2) || len(m.Lines) != 2 {
		t.Fatalf("merge row lines %+v", m.Lines)
	}
	if m.Lines[1].Color == m.Color {
		t.Fatal("merged branch has the same color as main")
	}
	if !hasLine(f, 0, 0, 0, 2) || !hasLine(f, 1, 0, 1, 1) || f.Color != m.Lines[1].Color {
		t.Fatalf("feature row %+v", f)
	}
	if !hasLine(c, 1, 0, 1, 2) || c.Color != m.Color {
		t.Fatalf("main row %+v", c)
	}
	// The fork point joins both lanes.
	if !hasLine(b, 0, 0, 0, 1) || !hasLine(b, 1, 0, 0, 1) {
		t.Fatalf("fork row %+v", b.Lines)
	}
	if len(a.Lines) != 1 || !hasLine(a, 0, 0, 0, 1) {
		t.Fatalf("root row %+v", a.Lines)
	}
}

func TestLayoutReservesDefaultBranch(t *testing.T) {
	rows := browse.Layout([]browse.Commit{
		commit("f2", "f1"),
		commit("f1", "m1"),
		commit("m1", "m0"),
		commit("m0"),
	}, "m1")
	if got := fmt.Sprint(cols(rows)); got != "[1 1 0 0]" {
		t.Fatalf("cols %s", got)
	}
	for _, l := range rows[0].Lines {
		if l.X1 == 0 || l.X2 == 0 {
			t.Fatalf("hidden lane drew a line: %+v", l)
		}
	}
	if !hasLine(rows[2], 1, 0, 0, 1) {
		t.Fatalf("feature does not join main: %+v", rows[2].Lines)
	}
}

func TestLayoutReusesLanes(t *testing.T) {
	// Main gets 50 merges of short feature branches.
	var commits []browse.Commit
	for i := 50; i > 0; i-- {
		commits = append(commits, commit(fmt.Sprint("m", i), fmt.Sprint("m", i-1), fmt.Sprint("f", i)), commit(fmt.Sprint("f", i), fmt.Sprint("m", i-1)))
	}
	commits = append(commits, commit("m0"))
	for _, r := range browse.Layout(commits, "m50") {
		for _, l := range r.Lines {
			if l.X1 > 1 || l.X2 > 1 {
				t.Fatalf("lanes grew at %s: %+v", r.SHA, l)
			}
		}
	}
}

func TestLayoutCapsWidth(t *testing.T) {
	var commits []browse.Commit
	for i := range 20 {
		commits = append(commits, commit(fmt.Sprint("t", i), "root"))
	}
	commits = append(commits, commit("root"))
	rows := browse.Layout(commits, "")
	for _, r := range rows {
		if r.Col >= browse.MaxLanes {
			t.Fatalf("col %d past the cap", r.Col)
		}
		for _, l := range r.Lines {
			if l.X1 >= browse.MaxLanes || l.X2 >= browse.MaxLanes {
				t.Fatalf("line past the cap: %+v", l)
			}
		}
	}
	if rows[19].Col != browse.MaxLanes-1 {
		t.Fatalf("last tip col %d", rows[19].Col)
	}
}

func TestCommitGraph(t *testing.T) {
	dir := makeRepo(t)
	ctx := context.Background()
	g, err := browse.CommitGraph(ctx, dir, "", "main", 0, 100)
	if err != nil {
		t.Fatal(err)
	}
	if len(g.Rows) != 2 || g.HasMore || g.Lanes != 2 {
		t.Fatalf("graph %+v", g)
	}
	second, first := g.Rows[0], g.Rows[1]
	if second.Subject != "second" || second.Col != 1 || first.Col != 0 {
		t.Fatalf("rows %+v", g.Rows)
	}
	if r := g.Refs[first.SHA]; len(r) != 1 || r[0].Name != "main" || !r[0].IsDefault || r[0].Kind != "branch" {
		t.Fatalf("main ref %+v", r)
	}
	if r := g.Refs[second.SHA]; len(r) != 1 || r[0].Name != "feature/login" {
		t.Fatalf("feature ref %+v", r)
	}

	g, _ = browse.CommitGraph(ctx, dir, "", "main", 0, 1)
	if len(g.Rows) != 1 || !g.HasMore {
		t.Fatalf("page 1 %+v", g)
	}
	g, _ = browse.CommitGraph(ctx, dir, "", "main", 1, 1)
	if len(g.Rows) != 1 || g.HasMore || g.Rows[0].Subject != "first" || g.Rows[0].Col != 0 {
		t.Fatalf("page 2 %+v", g)
	}

	g, _ = browse.CommitGraph(ctx, dir, "main", "main", 0, 100)
	if len(g.Rows) != 1 || g.Rows[0].Subject != "first" {
		t.Fatalf("main only %+v", g)
	}
}
