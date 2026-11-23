package web

import (
	"strconv"

	"plaingit/internal/pipelines"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

func (a *App) pipelinePages(r pageRequest, rc *RepoContext, role repos.Role, section string, rest []string, page pageFn) (*Page, error) {
	canRun := role >= repos.RoleWrite && !rc.IsMirror()
	if section == "pipelines" && len(rest) == 0 {
		list, err := a.pipelines.List(r.ctx, rc.ID, r.query.Get("ref"))
		if err != nil {
			return nil, err
		}
		return page("pipelines", map[string]any{"pipelines": list, "canRun": canRun, "configFile": pipelines.ConfigFile})
	}
	if len(rest) != 1 {
		return nil, httpx.NotFound()
	}
	id, err := strconv.ParseInt(rest[0], 10, 64)
	if err != nil {
		return nil, httpx.NotFound()
	}
	if section == "pipelines" {
		p, err := a.pipelines.Get(r.ctx, rc.ID, id)
		if err != nil {
			return nil, err
		}
		return page("pipeline", map[string]any{"pipeline": p, "canRun": canRun})
	}
	job, err := a.pipelines.GetJob(r.ctx, rc.ID, id)
	if err != nil {
		return nil, err
	}
	p, err := a.pipelines.Get(r.ctx, rc.ID, job.PipelineID)
	if err != nil {
		return nil, err
	}
	log, _, err := a.pipelines.ReadLog(r.ctx, rc.ID, id, 0)
	if err != nil {
		return nil, err
	}
	return page("job", map[string]any{"job": job, "pipeline": p, "log": string(log), "canRun": canRun})
}
