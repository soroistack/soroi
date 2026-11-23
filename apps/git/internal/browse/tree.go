package browse

import (
	"context"
	"sort"
	"strconv"
	"strings"

	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
)

type TreeEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Kind string `json:"kind"` // "dir", "file", "symlink" or "submodule"
	Size int64  `json:"size"`
}

func Tree(ctx context.Context, dir, commit, path string) ([]TreeEntry, error) {
	out, err := gitcmd.Output(ctx, dir, "ls-tree", "-z", "-l", commit+":"+path)
	if err != nil {
		if gitcmd.IsNotFound(err) {
			return nil, httpx.NotFound()
		}
		return nil, err
	}
	entries := []TreeEntry{}
	for _, rec := range strings.Split(string(out), "\x00") {
		meta, name, ok := strings.Cut(rec, "\t")
		if !ok {
			continue
		}
		f := strings.Fields(meta)
		if len(f) < 4 {
			continue
		}
		e := TreeEntry{Name: name, Path: strings.TrimPrefix(path+"/"+name, "/")}
		switch {
		case f[1] == "tree":
			e.Kind = "dir"
		case f[1] == "commit":
			e.Kind = "submodule"
		case f[0] == "120000":
			e.Kind = "symlink"
		default:
			e.Kind = "file"
			e.Size, _ = strconv.ParseInt(f[3], 10, 64)
		}
		entries = append(entries, e)
	}
	sort.SliceStable(entries, func(i, j int) bool {
		if (entries[i].Kind == "dir") != (entries[j].Kind == "dir") {
			return entries[i].Kind == "dir"
		}
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})
	return entries, nil
}

// PathKind returns "dir", "file" or "" when the path does not exist at the commit.
func PathKind(ctx context.Context, dir, commit, path string) string {
	if path == "" {
		return "dir"
	}
	out, err := gitcmd.Output(ctx, dir, "cat-file", "-t", commit+":"+path)
	if err != nil {
		return ""
	}
	switch strings.TrimSpace(string(out)) {
	case "tree":
		return "dir"
	case "blob":
		return "file"
	}
	return ""
}

const maxFinderFiles = 20000

// AllFiles lists every file path at the commit, for the file finder.
func AllFiles(ctx context.Context, dir, commit string) ([]string, error) {
	out, err := gitcmd.Output(ctx, dir, "ls-tree", "-r", "-z", "--name-only", commit)
	if err != nil {
		return nil, err
	}
	files := strings.Split(strings.TrimRight(string(out), "\x00"), "\x00")
	if len(files) > maxFinderFiles {
		files = files[:maxFinderFiles]
	}
	return files, nil
}
