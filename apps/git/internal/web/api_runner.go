package web

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"

	"plaingit/internal/pipelines"
	"plaingit/internal/platform/httpx"
)

// The runner protocol is in docs/runner-protocol.md. These handlers do not use the session or user
// tokens: a runner proves itself with a runner token, a job with its job token.
func (a *App) routeRunnerAPI(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/runners/register", a.runnerRegister)
	mux.HandleFunc("POST /api/v1/runner/jobs/request", a.runnerRequestJob)
	mux.HandleFunc("POST /api/v1/runner/jobs/{id}/log", a.runnerLog)
	mux.HandleFunc("POST /api/v1/runner/jobs/{id}/finish", a.runnerFinish)
}

func (a *App) runnerRegister(w http.ResponseWriter, r *http.Request) {
	var in pipelines.RegisterInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	id, token, err := a.pipelines.Register(r.Context(), in)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"id": id, "token": token})
}

func (a *App) runnerRequestJob(w http.ResponseWriter, r *http.Request) {
	token, _ := bearerToken(r)
	// The body is optional. A runner that sends concurrency shows its real capacity in the runners view.
	var in struct {
		Concurrency int `json:"concurrency"`
	}
	json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<12)).Decode(&in)
	runner, err := a.pipelines.RunnerByToken(r.Context(), token, in.Concurrency)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	job, err := a.pipelines.RequestJob(r.Context(), runner)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if job == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, job)
}

// jobFromToken checks the job token and that it belongs to the job in the URL.
func (a *App) jobFromToken(w http.ResponseWriter, r *http.Request) *pipelines.RunningJob {
	token, _ := bearerToken(r)
	job, err := a.pipelines.JobByToken(r.Context(), token)
	if err != nil {
		httpx.WriteError(w, r, err)
		return nil
	}
	if id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64); id != job.ID {
		httpx.WriteError(w, r, httpx.Unauthorized())
		return nil
	}
	return job
}

func (a *App) runnerLog(w http.ResponseWriter, r *http.Request) {
	job := a.jobFromToken(w, r)
	if job == nil {
		return
	}
	chunk, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		httpx.WriteError(w, r, httpx.BadRequest("A log chunk can be up to 1 MB"))
		return
	}
	cancel, err := a.pipelines.AppendLog(r.Context(), job, chunk)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]bool{"cancel": cancel})
}

func (a *App) runnerFinish(w http.ResponseWriter, r *http.Request) {
	job := a.jobFromToken(w, r)
	if job == nil {
		return
	}
	var in pipelines.FinishInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&in); err != nil {
		httpx.WriteError(w, r, httpx.BadRequest("Invalid JSON body"))
		return
	}
	if err := a.pipelines.Finish(r.Context(), job, in); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}
