package browse

import (
	"context"
	"sort"
	"strconv"
	"strings"

	"plaingit/internal/platform/gitcmd"
)

// MaxLanes caps the graph width. Lanes past the cap share the last column.
const MaxLanes = 12

// GraphLine is one stroke inside a row. Y is in half rows: 0 is the top edge, 1 the dot, 2 the bottom edge.
type GraphLine struct {
	X1    int `json:"x1"`
	Y1    int `json:"y1"`
	X2    int `json:"x2"`
	Y2    int `json:"y2"`
	Color int `json:"color"`
}

type GraphRow struct {
	Commit
	Col   int         `json:"col"`
	Color int         `json:"color"`
	Lines []GraphLine `json:"lines"`
}

type GraphRef struct {
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	IsDefault bool   `json:"isDefault,omitempty"`
}

type Graph struct {
	Rows    []GraphRow            `json:"rows"`
	Refs    map[string][]GraphRef `json:"refs"`
	Lanes   int                   `json:"lanes"`
	HasMore bool                  `json:"hasMore"`
}

// The empty body field keeps the record shape that parseCommits expects.
const graphFormat = "--format=%H%x00%P%x00%an%x00%ae%x00%at%x00%s%x00%x1e"

// CommitGraph lays out one page of history with lanes. An empty branch means all branches and tags.
// The layout always starts at the newest commit, so lanes and colors stay the same on every page.
func CommitGraph(ctx context.Context, dir, branch, defaultBranch string, skip, limit int) (*Graph, error) {
	args := []string{"log", graphFormat, "--date-order", "-n", strconv.Itoa(skip + limit + 1)}
	if branch == "" {
		args = append(args, "--branches", "--tags")
	} else {
		args = append(args, "--end-of-options", "refs/heads/"+branch)
	}
	out, err := gitcmd.Output(ctx, dir, args...)
	if err != nil {
		return nil, err
	}
	commits := parseCommits(out)
	reserve := ""
	if tip, err := gitcmd.Output(ctx, dir, "rev-parse", "--verify", "--quiet", "--end-of-options", "refs/heads/"+defaultBranch+"^{commit}"); err == nil {
		reserve = strings.TrimSpace(string(tip))
	}
	if branch != "" && branch != defaultBranch {
		reserve = ""
	}
	rows := Layout(commits, reserve)
	g := &Graph{Refs: map[string][]GraphRef{}}
	if skip < len(rows) {
		rows = rows[skip:]
	} else {
		rows = nil
	}
	if len(rows) > limit {
		rows, g.HasMore = rows[:limit], true
	}
	g.Rows = append([]GraphRow{}, rows...)
	for _, r := range g.Rows {
		g.Lanes = max(g.Lanes, r.Col+1)
		for _, l := range r.Lines {
			g.Lanes = max(g.Lanes, l.X1+1, l.X2+1)
		}
	}
	refs, err := graphRefs(ctx, dir, defaultBranch)
	if err != nil {
		return nil, err
	}
	for _, r := range g.Rows {
		if rs := refs[r.SHA]; len(rs) > 0 {
			g.Refs[r.SHA] = rs
		}
	}
	return g, nil
}

// graphRefs maps commit shas to the branches and tags that point at them. Annotated tags use the tagged commit.
func graphRefs(ctx context.Context, dir, defaultBranch string) (map[string][]GraphRef, error) {
	out, err := gitcmd.Output(ctx, dir, "for-each-ref", "--format=%(refname)%00%(objectname)%00%(*objectname)", "refs/heads/", "refs/tags/")
	if err != nil {
		return nil, err
	}
	refs := map[string][]GraphRef{}
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		f := strings.Split(line, "\x00")
		if len(f) < 3 {
			continue
		}
		sha := f[1]
		if f[2] != "" {
			sha = f[2]
		}
		ref := GraphRef{}
		if name, ok := strings.CutPrefix(f[0], "refs/heads/"); ok {
			ref = GraphRef{Name: name, Kind: "branch", IsDefault: name == defaultBranch}
		} else {
			ref = GraphRef{Name: strings.TrimPrefix(f[0], "refs/tags/"), Kind: "tag"}
		}
		refs[sha] = append(refs[sha], ref)
	}
	// The default branch comes first, then other branches, then tags.
	rank := func(r GraphRef) int {
		switch {
		case r.IsDefault:
			return 0
		case r.Kind == "branch":
			return 1
		}
		return 2
	}
	for _, rs := range refs {
		sort.SliceStable(rs, func(i, j int) bool { return rank(rs[i]) < rank(rs[j]) })
	}
	return refs, nil
}

type lane struct {
	sha    string
	color  int
	hidden bool
}

// Layout gives each commit a column and the lines to draw in its row. Commits must come children first.
// Each lane holds the sha it expects next. A commit takes the leftmost lane that expects it, and other
// lanes that expect it join it. The first parent continues in that lane. Other parents use a lane that
// already expects them, or a free lane. Reserve keeps lane 0 for that sha, so the default branch stays left.
func Layout(commits []Commit, reserve string) []GraphRow {
	var lanes []lane
	color := 0
	newColor := func() int {
		color++
		return color - 1
	}
	if reserve != "" {
		lanes = append(lanes, lane{sha: reserve, color: newColor(), hidden: true})
	}
	free := func(skip int) int {
		for i, l := range lanes {
			if l.sha == "" && i != skip {
				return i
			}
		}
		lanes = append(lanes, lane{})
		return len(lanes) - 1
	}
	rows := make([]GraphRow, 0, len(commits))
	for _, c := range commits {
		row := GraphRow{Commit: c, Col: -1, Lines: []GraphLine{}}
		for i, l := range lanes {
			if l.sha != c.SHA {
				continue
			}
			if row.Col < 0 {
				row.Col = i
			}
			if !l.hidden {
				row.Lines = append(row.Lines, GraphLine{X1: i, Y1: 0, X2: row.Col, Y2: 1, Color: l.color})
			}
		}
		if row.Col < 0 {
			row.Col = free(-1)
			lanes[row.Col] = lane{sha: c.SHA, color: newColor()}
		}
		row.Color = lanes[row.Col].color
		for i, l := range lanes {
			if l.sha != "" && l.sha != c.SHA && !l.hidden {
				row.Lines = append(row.Lines, GraphLine{X1: i, Y1: 0, X2: i, Y2: 2, Color: l.color})
			}
			if l.sha == c.SHA && i != row.Col {
				lanes[i] = lane{}
			}
		}
		if len(c.Parents) == 0 {
			lanes[row.Col] = lane{}
		} else {
			lanes[row.Col] = lane{sha: c.Parents[0], color: row.Color}
			row.Lines = append(row.Lines, GraphLine{X1: row.Col, Y1: 1, X2: row.Col, Y2: 2, Color: row.Color})
		}
		for _, p := range c.Parents[min(1, len(c.Parents)):] {
			target := -1
			for i, l := range lanes {
				if l.sha == p && !l.hidden {
					target = i
					break
				}
			}
			if target < 0 {
				target = free(row.Col)
				lanes[target] = lane{sha: p, color: newColor()}
			}
			row.Lines = append(row.Lines, GraphLine{X1: row.Col, Y1: 1, X2: target, Y2: 2, Color: lanes[target].color})
		}
		for len(lanes) > 0 && lanes[len(lanes)-1].sha == "" {
			lanes = lanes[:len(lanes)-1]
		}
		clampRow(&row)
		rows = append(rows, row)
	}
	return rows
}

func clampRow(r *GraphRow) {
	c := func(x int) int { return min(x, MaxLanes-1) }
	r.Col = c(r.Col)
	for i := range r.Lines {
		r.Lines[i].X1, r.Lines[i].X2 = c(r.Lines[i].X1), c(r.Lines[i].X2)
	}
}
