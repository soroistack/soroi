package web

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"

	"plaingit/internal/platform/httpx"
)

// The MCP server speaks JSON-RPC over plain HTTP POST (the streamable HTTP transport without server push).
// Each tool runs the matching API v1 request as the caller, so tools and the API share one set of
// permission checks.

const mcpProtocol = "2025-06-18"

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type mcpTool struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
	// call turns the arguments into an API v1 request: method, path, JSON body.
	call func(args map[string]any) (string, string, any, error) `json:"-"`
}

func schema(required []string, props map[string]any) map[string]any {
	return map[string]any{"type": "object", "properties": props, "required": required}
}

var (
	repoProp   = map[string]any{"type": "string", "description": "Repository as owner/name, for example kaarel/shop"}
	numberProp = map[string]any{"type": "integer", "description": "Merge request number"}
	idProp     = map[string]any{"type": "integer", "description": "Pipeline ID"}
)

func str(args map[string]any, key string) string {
	v, _ := args[key].(string)
	return v
}

func num(args map[string]any, key string) int64 {
	switch v := args[key].(type) {
	case float64:
		return int64(v)
	case string:
		var n int64
		fmt.Sscan(v, &n)
		return n
	}
	return 0
}

func repoPath(args map[string]any) (string, error) {
	r := strings.Trim(str(args, "repo"), "/")
	if strings.Count(r, "/") != 1 {
		return "", fmt.Errorf("repo must look like owner/name")
	}
	return "/api/v1/repos/" + r, nil
}

func mcpTools() []mcpTool {
	withRepo := func(fn func(base string, args map[string]any) (string, string, any)) func(map[string]any) (string, string, any, error) {
		return func(args map[string]any) (string, string, any, error) {
			base, err := repoPath(args)
			if err != nil {
				return "", "", nil, err
			}
			m, p, b := fn(base, args)
			return m, p, b, nil
		}
	}
	return []mcpTool{
		{Name: "whoami", Description: "Show the user this token belongs to.", InputSchema: schema(nil, map[string]any{}),
			call: func(map[string]any) (string, string, any, error) { return "GET", "/api/v1/user", nil, nil }},
		{Name: "list_repos", Description: "List the repositories you own or work on.", InputSchema: schema(nil, map[string]any{}),
			call: func(map[string]any) (string, string, any, error) { return "GET", "/api/v1/repos", nil, nil }},
		{Name: "get_repo", Description: "Show one repository with its clone URLs and default branch.",
			InputSchema: schema([]string{"repo"}, map[string]any{"repo": repoProp}),
			call:        withRepo(func(b string, _ map[string]any) (string, string, any) { return "GET", b, nil })},
		{Name: "read_file", Description: "Read a file from a repository at a branch, tag or commit.",
			InputSchema: schema([]string{"repo", "path"}, map[string]any{"repo": repoProp,
				"path": map[string]any{"type": "string", "description": "File path, for example src/main.go"},
				"ref":  map[string]any{"type": "string", "description": "Branch, tag or commit. Defaults to the default branch."}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				p := b + "/contents/" + strings.TrimLeft(str(a, "path"), "/")
				if ref := str(a, "ref"); ref != "" {
					p += "?ref=" + url.QueryEscape(ref)
				}
				return "GET", p, nil
			})},
		{Name: "list_merge_requests", Description: "List merge requests of a repository.",
			InputSchema: schema([]string{"repo"}, map[string]any{"repo": repoProp,
				"state": map[string]any{"type": "string", "enum": []string{"open", "merged", "closed", "all"}}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "GET", b + "/merge_requests?state=" + url.QueryEscape(str(a, "state")), nil
			})},
		{Name: "get_merge_request", Description: "Show a merge request with its comments, check state and whether it can merge.",
			InputSchema: schema([]string{"repo", "number"}, map[string]any{"repo": repoProp, "number": numberProp}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "GET", fmt.Sprintf("%s/merge_requests/%d", b, num(a, "number")), nil
			})},
		{Name: "create_merge_request", Description: "Open a merge request from a pushed branch.",
			InputSchema: schema([]string{"repo", "title", "source_branch"}, map[string]any{"repo": repoProp,
				"title": map[string]any{"type": "string"}, "description": map[string]any{"type": "string"},
				"source_branch": map[string]any{"type": "string"},
				"target_branch": map[string]any{"type": "string", "description": "Defaults to the default branch"}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "POST", b + "/merge_requests", map[string]string{"title": str(a, "title"), "description": str(a, "description"),
					"sourceBranch": str(a, "source_branch"), "targetBranch": str(a, "target_branch")}
			})},
		{Name: "comment_on_merge_request", Description: "Add a comment to a merge request. Markdown works.",
			InputSchema: schema([]string{"repo", "number", "body"}, map[string]any{"repo": repoProp, "number": numberProp, "body": map[string]any{"type": "string"}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "POST", fmt.Sprintf("%s/merge_requests/%d/comments", b, num(a, "number")), map[string]string{"body": str(a, "body")}
			})},
		{Name: "merge_merge_request", Description: "Merge an open merge request with a merge commit, or squash it into one commit.",
			InputSchema: schema([]string{"repo", "number"}, map[string]any{"repo": repoProp, "number": numberProp,
				"delete_source": map[string]any{"type": "boolean", "description": "Delete the source branch after the merge"},
				"squash":        map[string]any{"type": "boolean", "description": "Squash all commits into one instead of a merge commit"}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				del, _ := a["delete_source"].(bool)
				squash, _ := a["squash"].(bool)
				return "POST", fmt.Sprintf("%s/merge_requests/%d/merge", b, num(a, "number")), map[string]bool{"deleteSource": del, "squash": squash}
			})},
		{Name: "list_pipelines", Description: "List the last 50 pipelines of a repository, with their jobs.",
			InputSchema: schema([]string{"repo"}, map[string]any{"repo": repoProp, "ref": map[string]any{"type": "string", "description": "Only this branch or tag"}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "GET", b + "/pipelines?ref=" + url.QueryEscape(str(a, "ref")), nil
			})},
		{Name: "get_pipeline", Description: "Show a pipeline and the state of each job.",
			InputSchema: schema([]string{"repo", "id"}, map[string]any{"repo": repoProp, "id": idProp}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "GET", fmt.Sprintf("%s/pipelines/%d", b, num(a, "id")), nil
			})},
		{Name: "run_pipeline", Description: "Run the pipeline of a branch now.",
			InputSchema: schema([]string{"repo"}, map[string]any{"repo": repoProp, "ref": map[string]any{"type": "string", "description": "Branch, defaults to the default branch"}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "POST", b + "/pipelines", map[string]string{"ref": str(a, "ref")}
			})},
		{Name: "retry_pipeline", Description: "Run a pipeline again for the same commit.",
			InputSchema: schema([]string{"repo", "id"}, map[string]any{"repo": repoProp, "id": idProp}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "POST", fmt.Sprintf("%s/pipelines/%d/retry", b, num(a, "id")), map[string]any{}
			})},
		{Name: "cancel_pipeline", Description: "Cancel the unfinished jobs of a pipeline.",
			InputSchema: schema([]string{"repo", "id"}, map[string]any{"repo": repoProp, "id": idProp}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "POST", fmt.Sprintf("%s/pipelines/%d/cancel", b, num(a, "id")), map[string]any{}
			})},
		{Name: "get_job_log", Description: "Read the log of a pipeline job. Use it to find why a job failed.",
			InputSchema: schema([]string{"repo", "job_id"}, map[string]any{"repo": repoProp, "job_id": map[string]any{"type": "integer"}}),
			call: withRepo(func(b string, a map[string]any) (string, string, any) {
				return "GET", fmt.Sprintf("%s/jobs/%d/log", b, num(a, "job_id")), nil
			})},
		{Name: "list_workspaces", Description: "List your workspaces: your personal one and the team workspaces you belong to.", InputSchema: schema(nil, map[string]any{}),
			call: func(map[string]any) (string, string, any, error) { return "GET", "/api/v1/workspaces", nil, nil }},
	}
}

// maxToolText keeps one tool answer small enough for a model's context. Long logs keep their end.
const maxToolText = 60000

func (a *App) serveMCP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		http.Error(w, "Use POST with a JSON-RPC message", http.StatusMethodNotAllowed)
		return
	}
	viewer := httpx.ViewerFrom(r.Context())
	if viewer == nil {
		w.Header().Set("WWW-Authenticate", `Bearer realm="PlainGit", error="invalid_token"`)
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Send an access token: Authorization: Bearer pgt_..."})
		return
	}
	var req rpcRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, rpcResponse{JSONRPC: "2.0", ID: json.RawMessage("null"), Error: &rpcError{-32700, "Parse error"}})
		return
	}
	if len(req.ID) == 0 {
		// A notification, like notifications/initialized, gets no answer.
		w.WriteHeader(http.StatusAccepted)
		return
	}
	resp := rpcResponse{JSONRPC: "2.0", ID: req.ID}
	switch req.Method {
	case "initialize":
		var p struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		json.Unmarshal(req.Params, &p)
		version := mcpProtocol
		if p.ProtocolVersion == "2025-03-26" {
			version = p.ProtocolVersion
		}
		resp.Result = map[string]any{
			"protocolVersion": version,
			"capabilities":    map[string]any{"tools": map[string]any{}},
			"serverInfo":      map[string]string{"name": "plaingit", "version": "1"},
			"instructions":    "Tools for PlainGit repositories, merge requests and pipelines. Name a repository as owner/name.",
		}
	case "ping":
		resp.Result = map[string]any{}
	case "tools/list":
		resp.Result = map[string]any{"tools": mcpTools()}
	case "tools/call":
		resp.Result = a.callTool(r, req.Params)
	default:
		resp.Error = &rpcError{-32601, "Method not found: " + req.Method}
	}
	httpx.WriteJSON(w, http.StatusOK, resp)
}

func toolResult(text string, isError bool) map[string]any {
	if len(text) > maxToolText {
		text = "[output cut, showing the end]\n" + text[len(text)-maxToolText:]
	}
	return map[string]any{"content": []map[string]string{{"type": "text", "text": text}}, "isError": isError}
}

func (a *App) callTool(r *http.Request, params json.RawMessage) map[string]any {
	var p struct {
		Name      string         `json:"name"`
		Arguments map[string]any `json:"arguments"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		return toolResult("Invalid tool call", true)
	}
	if p.Arguments == nil {
		p.Arguments = map[string]any{}
	}
	for _, t := range mcpTools() {
		if t.Name != p.Name {
			continue
		}
		method, path, body, err := t.call(p.Arguments)
		if err != nil {
			return toolResult(err.Error(), true)
		}
		return a.runInternal(r, method, path, body)
	}
	return toolResult("Unknown tool: "+p.Name, true)
}

// runInternal sends a request through the app's own routes as the same viewer.
func (a *App) runInternal(r *http.Request, method, path string, body any) map[string]any {
	var rd *bytes.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	} else {
		rd = bytes.NewReader(nil)
	}
	req := httptest.NewRequestWithContext(r.Context(), method, path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	a.mux.ServeHTTP(rec, req)
	text := rec.Body.String()
	if strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") {
		var v any
		if json.Unmarshal(rec.Body.Bytes(), &v) == nil {
			if pretty, err := json.MarshalIndent(v, "", "  "); err == nil {
				text = string(pretty)
			}
		}
	}
	return toolResult(text, rec.Code >= 400)
}
