package pipelines

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"plaingit/internal/checks"
	"plaingit/internal/platform/gitcmd"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

// Service runs the pipeline bookkeeping. Runners pull jobs from it; nothing here starts processes.
type Service struct {
	db      *sql.DB
	dataDir string
	baseURL string

	mu   sync.Mutex
	wake chan struct{}
}

func New(conn *sql.DB, dataDir, baseURL string) *Service {
	return &Service{db: conn, dataDir: dataDir, baseURL: strings.TrimRight(baseURL, "/"), wake: make(chan struct{})}
}

// notify wakes every runner that waits in a long poll, because a job became pending.
func (s *Service) notify() {
	s.mu.Lock()
	close(s.wake)
	s.wake = make(chan struct{})
	s.mu.Unlock()
}

func (s *Service) waitChan() <-chan struct{} {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.wake
}

func (s *Service) logPath(jobID int64) string {
	return filepath.Join(s.dataDir, "logs", fmt.Sprintf("%d.log", jobID))
}

type Job struct {
	ID         int64  `json:"id"`
	PipelineID int64  `json:"pipelineId"`
	Name       string `json:"name"`
	Stage      string `json:"stage"`
	State      string `json:"state"`
	Image      string `json:"image,omitempty"`
	ExitCode   *int   `json:"exitCode,omitempty"`
	LogSize    int64  `json:"logSize"`
	CreatedAt  int64  `json:"createdAt"`
	StartedAt  *int64 `json:"startedAt"`
	FinishedAt *int64 `json:"finishedAt"`
	RunnerName string `json:"runnerName,omitempty"`
	stageIndex int
	repoID     int64
}

type Pipeline struct {
	ID          int64  `json:"id"`
	RepoID      int64  `json:"-"`
	Ref         string `json:"ref"`
	SHA         string `json:"sha"`
	State       string `json:"state"`
	Error       string `json:"error,omitempty"`
	TriggeredBy string `json:"triggeredBy,omitempty"`
	CreatedAt   int64  `json:"createdAt"`
	StartedAt   *int64 `json:"startedAt"`
	FinishedAt  *int64 `json:"finishedAt"`
	Jobs        []Job  `json:"jobs"`
}

// RefName is the short branch or tag name, like "main" for refs/heads/main.
func RefName(ref string) string {
	if s, ok := strings.CutPrefix(ref, "refs/heads/"); ok {
		return s
	}
	if s, ok := strings.CutPrefix(ref, "refs/tags/"); ok {
		return s
	}
	return ref
}

// readConfig returns nil when the commit has no pipeline file.
func readConfig(ctx context.Context, dir, sha string) ([]byte, bool) {
	out, err := gitcmd.Output(ctx, dir, "show", "--end-of-options", sha+":"+ConfigFile)
	if err != nil {
		return nil, false
	}
	return out, true
}

// CreateForPush starts a pipeline when the pushed commit has a pipeline file. It returns nil when there is none.
func (s *Service) CreateForPush(ctx context.Context, repo *repos.Repo, ref, sha string, triggerUserID int64) (*Pipeline, error) {
	src, ok := readConfig(ctx, repo.Dir, sha)
	if !ok {
		return nil, nil
	}
	return s.create(ctx, repo, ref, sha, triggerUserID, src)
}

func (s *Service) create(ctx context.Context, repo *repos.Repo, ref, sha string, triggerUserID int64, src []byte) (*Pipeline, error) {
	now := time.Now().Unix()
	cfg, parseErr := ParseConfig(src)
	trigger := any(nil)
	if triggerUserID != 0 {
		trigger = triggerUserID
	}
	if parseErr != nil {
		// A broken file still shows as a failed pipeline, so the author sees why nothing ran.
		res, err := s.db.ExecContext(ctx, `INSERT INTO pipelines (repo_id, ref, sha, state, trigger_user_id, error, created_at, finished_at)
VALUES (?, ?, ?, 'failed', ?, ?, ?, ?)`, repo.ID, ref, sha, trigger, parseErr.Error(), now, now)
		if err != nil {
			return nil, err
		}
		id, _ := res.LastInsertId()
		checks.Set(ctx, s.db, repo.ID, 0, sha, checks.Input{State: "failure", Context: "ci/pipeline", Description: trim(parseErr.Error(), 300), TargetURL: s.pipelineURL(repo, id)})
		return s.Get(ctx, repo.ID, id)
	}

	refName := RefName(ref)
	stageOf := map[string]int{}
	for i, st := range cfg.Stages {
		stageOf[st] = i
	}
	jobs := []JobSpec{}
	firstStage := -1
	for _, j := range cfg.Jobs {
		if !j.Runs(refName) {
			continue
		}
		jobs = append(jobs, j)
		if firstStage == -1 || stageOf[j.Stage] < firstStage {
			firstStage = stageOf[j.Stage]
		}
	}
	if len(jobs) == 0 {
		return nil, nil
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `INSERT INTO pipelines (repo_id, ref, sha, state, trigger_user_id, created_at) VALUES (?, ?, ?, 'pending', ?, ?)`,
		repo.ID, ref, sha, trigger, now)
	if err != nil {
		return nil, err
	}
	pipelineID, _ := res.LastInsertId()
	for _, j := range jobs {
		vars := map[string]string{}
		for k, v := range cfg.Variables {
			vars[k] = v
		}
		for k, v := range j.Variables {
			vars[k] = v
		}
		image := j.Image
		if image == "" {
			image = cfg.Image
		}
		script, _ := json.Marshal(j.Script)
		varsJSON, _ := json.Marshal(vars)
		state := "created"
		if stageOf[j.Stage] == firstStage {
			state = "pending"
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO jobs (pipeline_id, repo_id, name, stage, stage_index, image, script, variables, state, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, pipelineID, repo.ID, j.Name, j.Stage, stageOf[j.Stage], image, string(script), string(varsJSON), state, now); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	p, err := s.Get(ctx, repo.ID, pipelineID)
	if err != nil {
		return nil, err
	}
	for _, j := range p.Jobs {
		s.reportJob(ctx, repo, p, j)
	}
	s.notify()
	return p, nil
}

func trim(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}

func (s *Service) pipelineURL(repo *repos.Repo, id int64) string {
	return fmt.Sprintf("%s/%s/%s/pipelines/%d", s.baseURL, repo.Namespace, repo.Name, id)
}

func (s *Service) jobURL(repo *repos.Repo, id int64) string {
	return fmt.Sprintf("%s/%s/%s/jobs/%d", s.baseURL, repo.Namespace, repo.Name, id)
}

var checkStates = map[string]struct{ state, desc string }{
	"created":  {"pending", "Waiting for an earlier stage"},
	"pending":  {"pending", "Waiting for a runner"},
	"running":  {"pending", "Running"},
	"success":  {"success", "Passed"},
	"failed":   {"failure", "Failed"},
	"canceled": {"error", "Canceled"},
	"skipped":  {"error", "Skipped because an earlier job failed"},
}

// reportJob mirrors the job as a commit status, so commits and merge requests show it like any other CI.
func (s *Service) reportJob(ctx context.Context, repo *repos.Repo, p *Pipeline, j Job) {
	st := checkStates[j.State]
	if _, err := checks.Set(ctx, s.db, repo.ID, 0, p.SHA, checks.Input{State: st.state, Context: "ci/" + j.Name, Description: st.desc, TargetURL: s.jobURL(repo, j.ID)}); err != nil {
		slog.Warn("report job status", "job", j.ID, "err", err)
	}
}

const pipelineSelect = `SELECT p.id, p.repo_id, p.ref, p.sha, p.state, p.error, COALESCE(n.slug, ''), p.created_at, p.started_at, p.finished_at
FROM pipelines p LEFT JOIN users u ON u.id = p.trigger_user_id LEFT JOIN namespaces n ON n.id = u.namespace_id `

func scanPipeline(scan func(...any) error) (*Pipeline, error) {
	var p Pipeline
	err := scan(&p.ID, &p.RepoID, &p.Ref, &p.SHA, &p.State, &p.Error, &p.TriggeredBy, &p.CreatedAt, &p.StartedAt, &p.FinishedAt)
	return &p, err
}

func (s *Service) Get(ctx context.Context, repoID, id int64) (*Pipeline, error) {
	p, err := scanPipeline(s.db.QueryRowContext(ctx, pipelineSelect+"WHERE p.id = ? AND p.repo_id = ?", id, repoID).Scan)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	if err != nil {
		return nil, err
	}
	p.Jobs, err = s.jobsOf(ctx, p.ID)
	return p, err
}

const jobSelect = `SELECT j.id, j.pipeline_id, j.repo_id, j.name, j.stage, j.stage_index, j.state, j.image, j.exit_code, j.log_size,
  j.created_at, j.started_at, j.finished_at, COALESCE(r.name, '')
FROM jobs j LEFT JOIN runners r ON r.id = j.runner_id `

func scanJob(scan func(...any) error) (*Job, error) {
	var j Job
	err := scan(&j.ID, &j.PipelineID, &j.repoID, &j.Name, &j.Stage, &j.stageIndex, &j.State, &j.Image, &j.ExitCode, &j.LogSize,
		&j.CreatedAt, &j.StartedAt, &j.FinishedAt, &j.RunnerName)
	return &j, err
}

func (s *Service) jobsOf(ctx context.Context, pipelineID int64) ([]Job, error) {
	rows, err := s.db.QueryContext(ctx, jobSelect+"WHERE j.pipeline_id = ? ORDER BY j.stage_index, j.id", pipelineID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Job{}
	for rows.Next() {
		j, err := scanJob(rows.Scan)
		if err != nil {
			return nil, err
		}
		out = append(out, *j)
	}
	return out, rows.Err()
}

// GetJob returns a job of the repo.
func (s *Service) GetJob(ctx context.Context, repoID, id int64) (*Job, error) {
	j, err := scanJob(s.db.QueryRowContext(ctx, jobSelect+"WHERE j.id = ? AND j.repo_id = ?", id, repoID).Scan)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	return j, err
}

// List returns the last 50 pipelines of the repo, newest first. A non-empty ref limits it to one branch or tag.
func (s *Service) List(ctx context.Context, repoID int64, ref string) ([]Pipeline, error) {
	q, args := pipelineSelect+"WHERE p.repo_id = ?", []any{repoID}
	if ref != "" {
		q += " AND (p.ref = ? OR p.ref = ? OR p.ref = ?)"
		args = append(args, ref, "refs/heads/"+ref, "refs/tags/"+ref)
	}
	rows, err := s.db.QueryContext(ctx, q+" ORDER BY p.id DESC LIMIT 50", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Pipeline{}
	for rows.Next() {
		p, err := scanPipeline(rows.Scan)
		if err != nil {
			return nil, err
		}
		out = append(out, *p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()
	for i := range out {
		if out[i].Jobs, err = s.jobsOf(ctx, out[i].ID); err != nil {
			return nil, err
		}
	}
	return out, nil
}

// RunForBranch starts a pipeline for the current commit of a branch, for the "Run pipeline" button.
func (s *Service) RunForBranch(ctx context.Context, repo *repos.Repo, userID int64, branch string) (*Pipeline, error) {
	out, err := gitcmd.Output(ctx, repo.Dir, "rev-parse", "--verify", "--quiet", "--end-of-options", "refs/heads/"+branch+"^{commit}")
	if err != nil {
		return nil, httpx.BadRequest("No branch with that name")
	}
	sha := strings.TrimSpace(string(out))
	src, ok := readConfig(ctx, repo.Dir, sha)
	if !ok {
		return nil, httpx.BadRequest(fmt.Sprintf("The branch has no %s file", ConfigFile))
	}
	p, err := s.create(ctx, repo, "refs/heads/"+branch, sha, userID, src)
	if err == nil && p == nil {
		return nil, httpx.BadRequest("No job in the pipeline file runs for this branch")
	}
	return p, err
}

// Retry starts a new pipeline for the same commit.
func (s *Service) Retry(ctx context.Context, repo *repos.Repo, userID, id int64) (*Pipeline, error) {
	old, err := s.Get(ctx, repo.ID, id)
	if err != nil {
		return nil, err
	}
	src, ok := readConfig(ctx, repo.Dir, old.SHA)
	if !ok {
		return nil, httpx.BadRequest(fmt.Sprintf("The commit has no %s file", ConfigFile))
	}
	p, err := s.create(ctx, repo, old.Ref, old.SHA, userID, src)
	if err == nil && p == nil {
		return nil, httpx.BadRequest("No job in the pipeline file runs for this ref")
	}
	return p, err
}

// Cancel stops waiting jobs at once. Running jobs get a cancel flag that the runner sees on its next log upload.
func (s *Service) Cancel(ctx context.Context, repo *repos.Repo, id int64) error {
	p, err := s.Get(ctx, repo.ID, id)
	if err != nil {
		return err
	}
	now := time.Now().Unix()
	if _, err := s.db.ExecContext(ctx, "UPDATE jobs SET state = 'canceled', finished_at = ? WHERE pipeline_id = ? AND state IN ('created', 'pending')", now, p.ID); err != nil {
		return err
	}
	if _, err := s.db.ExecContext(ctx, "UPDATE jobs SET cancel_requested = 1 WHERE pipeline_id = ? AND state = 'running'", p.ID); err != nil {
		return err
	}
	return s.advance(ctx, p.ID)
}

// advance moves the pipeline on after a job changed: it opens the next stage, skips stages after a
// failure, and sets the pipeline state. It also reports the job states as commit statuses.
func (s *Service) advance(ctx context.Context, pipelineID int64) error {
	var repoID int64
	if err := s.db.QueryRowContext(ctx, "SELECT repo_id FROM pipelines WHERE id = ?", pipelineID).Scan(&repoID); err != nil {
		return err
	}
	jobs, err := s.jobsOf(ctx, pipelineID)
	if err != nil {
		return err
	}
	now := time.Now().Unix()
	active, failed, canceled, started := false, false, false, false
	for _, j := range jobs {
		switch j.State {
		case "pending", "running":
			active = true
		case "failed":
			failed = true
		case "canceled":
			canceled = true
		}
		if j.StartedAt != nil {
			started = true
		}
	}
	if !active {
		next := -1
		for _, j := range jobs {
			if j.State == "created" && (next == -1 || j.stageIndex < next) {
				next = j.stageIndex
			}
		}
		if next >= 0 {
			if failed || canceled {
				s.db.ExecContext(ctx, "UPDATE jobs SET state = 'skipped', finished_at = ? WHERE pipeline_id = ? AND state = 'created'", now, pipelineID)
			} else {
				s.db.ExecContext(ctx, "UPDATE jobs SET state = 'pending' WHERE pipeline_id = ? AND state = 'created' AND stage_index = ?", pipelineID, next)
				active = true
				defer s.notify()
			}
		}
	}
	state := "pending"
	switch {
	case active && started:
		state = "running"
	case active:
		state = "pending"
	case failed:
		state = "failed"
	case canceled:
		state = "canceled"
	default:
		state = "success"
	}
	if active {
		_, err = s.db.ExecContext(ctx, "UPDATE pipelines SET state = ?, started_at = COALESCE(started_at, CASE WHEN ? THEN ? END) WHERE id = ?", state, started, now, pipelineID)
	} else {
		_, err = s.db.ExecContext(ctx, "UPDATE pipelines SET state = ?, finished_at = ? WHERE id = ?", state, now, pipelineID)
	}
	if err != nil {
		return err
	}
	repo, err := repos.ByID(ctx, s.db, s.dataDir, repoID)
	if err != nil {
		return err
	}
	p, err := s.Get(ctx, repoID, pipelineID)
	if err != nil {
		return err
	}
	for _, j := range p.Jobs {
		s.reportJob(ctx, repo, p, j)
	}
	return nil
}
