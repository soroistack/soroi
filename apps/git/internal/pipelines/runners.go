package pipelines

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"plaingit/internal/accounts"
	"plaingit/internal/platform/httpx"
	"plaingit/internal/repos"
)

const (
	registrationKey = "runner_registration_token"
	maxLogBytes     = 32 << 20
)

// PollWait is how long a job request waits for work. Tests make it short.
var PollWait = 25 * time.Second

type Runner struct {
	ID         int64    `json:"id"`
	Name       string   `json:"name"`
	Labels     []string `json:"labels"`
	Executor   string   `json:"executor"`
	Version    string   `json:"version"`
	Capacity   int      `json:"capacity"`
	LastSeenAt *int64   `json:"lastSeenAt"`
	CreatedAt  int64    `json:"createdAt"`
	Online     bool     `json:"online"`
	Owner      string   `json:"owner"`
	// Scope is "all" (every project the owner can push to), "selected" (Projects) or "instance" (every project).
	Scope    string       `json:"scope"`
	Projects []ProjectRef `json:"projects"`
	// Busy24h is the share of the last 24 hours the runner spent on jobs, 0 to 100, per slot.
	Busy24h int          `json:"busy24h"`
	Running []RunningRef `json:"running"`
	ownerID *int64
}

// ProjectRef names a repository a runner builds.
type ProjectRef struct {
	ID       int64  `json:"id"`
	FullName string `json:"fullName"`
}

// RunningRef is a job a runner works on now, for the runners view.
type RunningRef struct {
	JobID      int64  `json:"jobId"`
	Name       string `json:"name"`
	PipelineID int64  `json:"pipelineId"`
	Repo       string `json:"repo"`
	StartedAt  int64  `json:"startedAt"`
}

// Usage sums up a list of runners: what is online, how many job slots are in use, and what waits.
type Usage struct {
	Online      int `json:"online"`
	Total       int `json:"total"`
	Slots       int `json:"slots"`
	SlotsInUse  int `json:"slotsInUse"`
	Percent     int `json:"percent"`
	WaitingJobs int `json:"waitingJobs"`
}

// A runner that asked for work in the last two minutes is online. Idle runners ask every 25 seconds.
const onlineWindow = 120

// RegistrationToken returns the user's token for registering runners, making one on first use.
// The token is stored per personal namespace. A nil namespace is the old instance-wide token.
func (s *Service) RegistrationToken(ctx context.Context, nsID *int64) (string, error) {
	var token string
	var err error
	if nsID == nil {
		err = s.db.QueryRowContext(ctx, "SELECT value FROM settings WHERE key = ?", registrationKey).Scan(&token)
	} else {
		err = s.db.QueryRowContext(ctx, "SELECT token FROM runner_tokens WHERE namespace_id = ?", *nsID).Scan(&token)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return s.ResetRegistrationToken(ctx, nsID)
	}
	return token, err
}

// ResetRegistrationToken makes a new token. Runners that already registered keep working.
func (s *Service) ResetRegistrationToken(ctx context.Context, nsID *int64) (string, error) {
	token := accounts.NewSecret("pgrt_")
	var err error
	if nsID == nil {
		_, err = s.db.ExecContext(ctx, `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, registrationKey, token)
	} else {
		_, err = s.db.ExecContext(ctx, `INSERT INTO runner_tokens (namespace_id, token) VALUES (?, ?) ON CONFLICT (namespace_id) DO UPDATE SET token = excluded.token`, *nsID, token)
	}
	return token, err
}

type RegisterInput struct {
	Token    string   `json:"token"`
	Name     string   `json:"name"`
	Labels   []string `json:"labels"`
	Executor string   `json:"executor"`
	Version  string   `json:"version"`
}

// tokenOwner finds whose registration token this is. A personal token gives the user, the instance
// token gives no owner and the instance scope. ok is false for an unknown token.
func (s *Service) tokenOwner(ctx context.Context, token string) (ownerID *int64, scope string, ok bool) {
	if !strings.HasPrefix(token, "pgrt_") {
		return nil, "", false
	}
	var shared string
	if s.db.QueryRowContext(ctx, "SELECT value FROM settings WHERE key = ?", registrationKey).Scan(&shared) == nil && shared == token {
		return nil, "instance", true
	}
	var userID int64
	err := s.db.QueryRowContext(ctx, `SELECT u.id FROM runner_tokens t JOIN users u ON u.namespace_id = t.namespace_id WHERE t.token = ?`, token).Scan(&userID)
	if err != nil {
		return nil, "", false
	}
	return &userID, "all", true
}

func (s *Service) Register(ctx context.Context, in RegisterInput) (int64, string, error) {
	ownerID, scope, ok := s.tokenOwner(ctx, in.Token)
	if !ok {
		return 0, "", httpx.Unauthorized()
	}
	name := strings.TrimSpace(in.Name)
	if name == "" || len(name) > 80 {
		return 0, "", httpx.BadRequest("Give the runner a name, up to 80 characters")
	}
	token := accounts.NewSecret("pgr_")
	now := time.Now().Unix()
	res, err := s.db.ExecContext(ctx, `INSERT INTO runners (name, labels, executor, version, token_hash, last_seen_at, created_at, owner_user_id, scope)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, name, strings.Join(in.Labels, ","), in.Executor, in.Version, accounts.HashSecret(token), now, now, ownerID, scope)
	if err != nil {
		return 0, "", err
	}
	id, _ := res.LastInsertId()
	return id, token, nil
}

// ListRunners returns the runners a user owns. With withInstance, it adds the runners that build
// every project on the instance, for admins.
func (s *Service) ListRunners(ctx context.Context, userID int64, withInstance bool) ([]Runner, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT r.id, r.name, r.labels, r.executor, r.version, r.capacity, r.last_seen_at, r.created_at,
  r.scope, r.owner_user_id, COALESCE(n.slug, '')
FROM runners r LEFT JOIN users u ON u.id = r.owner_user_id LEFT JOIN namespaces n ON n.id = u.namespace_id
WHERE r.owner_user_id = ?1 OR (?2 AND r.scope = 'instance') ORDER BY r.id`, userID, withInstance)
	if err != nil {
		return nil, err
	}
	out := []Runner{}
	for rows.Next() {
		var r Runner
		var labels string
		if err := rows.Scan(&r.ID, &r.Name, &labels, &r.Executor, &r.Version, &r.Capacity, &r.LastSeenAt, &r.CreatedAt, &r.Scope, &r.ownerID, &r.Owner); err != nil {
			rows.Close()
			return nil, err
		}
		r.Labels = []string{}
		if labels != "" {
			r.Labels = strings.Split(labels, ",")
		}
		out = append(out, r)
	}
	rows.Close()
	now := time.Now().Unix()
	for i := range out {
		r := &out[i]
		r.Online = r.LastSeenAt != nil && now-*r.LastSeenAt < onlineWindow
		if r.Running, err = s.runningJobs(ctx, r.ID); err != nil {
			return nil, err
		}
		if r.Projects, err = s.runnerProjects(ctx, r.ID); err != nil {
			return nil, err
		}
		var busy int64
		// Each job counts only the part that falls inside the last 24 hours.
		s.db.QueryRowContext(ctx, `SELECT COALESCE(SUM(MIN(COALESCE(finished_at, ?1), ?1) - MAX(started_at, ?1 - 86400)), 0)
FROM jobs WHERE runner_id = ?2 AND started_at IS NOT NULL AND COALESCE(finished_at, ?1) > ?1 - 86400`, now, r.ID).Scan(&busy)
		r.Busy24h = int(min(100, busy*100/(86400*int64(max(1, r.Capacity)))))
	}
	return out, nil
}

func (s *Service) runnerProjects(ctx context.Context, runnerID int64) ([]ProjectRef, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT r.id, n.slug || '/' || r.name FROM runner_projects p JOIN repos r ON r.id = p.repo_id
JOIN namespaces n ON n.id = r.namespace_id WHERE p.runner_id = ? ORDER BY 2`, runnerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ProjectRef{}
	for rows.Next() {
		var p ProjectRef
		if err := rows.Scan(&p.ID, &p.FullName); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (s *Service) runningJobs(ctx context.Context, runnerID int64) ([]RunningRef, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT j.id, j.name, j.pipeline_id, n.slug || '/' || rp.name, j.started_at
FROM jobs j JOIN repos rp ON rp.id = j.repo_id JOIN namespaces n ON n.id = rp.namespace_id
WHERE j.runner_id = ? AND j.state = 'running' ORDER BY j.id`, runnerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []RunningRef{}
	for rows.Next() {
		var r RunningRef
		if err := rows.Scan(&r.JobID, &r.Name, &r.PipelineID, &r.Repo, &r.StartedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// SumUsage sums up a list of runners.
func SumUsage(runners []Runner, waiting int) Usage {
	u := Usage{Total: len(runners), WaitingJobs: waiting}
	for _, r := range runners {
		if !r.Online {
			continue
		}
		u.Online++
		u.Slots += max(1, r.Capacity)
		u.SlotsInUse += len(r.Running)
	}
	if u.Slots > 0 {
		u.Percent = min(100, u.SlotsInUse*100/u.Slots)
	}
	return u
}

// ownerCanPush is the SQL test that runner owner ?O may push to repo r. Runners only build such projects.
const ownerCanPush = `(r.namespace_id = (SELECT namespace_id FROM users WHERE id = ?O)
  OR EXISTS (SELECT 1 FROM collaborators c WHERE c.repo_id = r.id AND c.user_id = ?O AND c.role IN ('write', 'admin'))
  OR EXISTS (SELECT 1 FROM org_members m WHERE m.namespace_id = r.namespace_id AND m.user_id = ?O))`

// WaitingJobs counts pending jobs in projects the user can push to, or all pending jobs for an admin.
func (s *Service) WaitingJobs(ctx context.Context, userID int64, all bool) int {
	var n int
	if all {
		s.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM jobs WHERE state = 'pending'").Scan(&n)
		return n
	}
	s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM jobs j JOIN repos r ON r.id = j.repo_id WHERE j.state = 'pending' AND `+
		strings.ReplaceAll(ownerCanPush, "?O", "?1"), userID).Scan(&n)
	return n
}

// RunnerOwner returns who owns a runner. A nil owner means an instance runner without one.
func (s *Service) RunnerOwner(ctx context.Context, id int64) (*int64, error) {
	var owner sql.NullInt64
	err := s.db.QueryRowContext(ctx, "SELECT owner_user_id FROM runners WHERE id = ?", id).Scan(&owner)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.NotFound()
	}
	if err != nil || !owner.Valid {
		return nil, err
	}
	return &owner.Int64, nil
}

// SetProjects changes which projects a runner builds. The caller checked that the viewer may manage it,
// and that every repo in repoIDs is one the viewer can push to.
func (s *Service) SetProjects(ctx context.Context, runnerID int64, scope string, repoIDs []int64) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "UPDATE runners SET scope = ? WHERE id = ?", scope, runnerID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM runner_projects WHERE runner_id = ?", runnerID); err != nil {
		return err
	}
	if scope == "selected" {
		for _, id := range repoIDs {
			if _, err := tx.ExecContext(ctx, "INSERT OR IGNORE INTO runner_projects (runner_id, repo_id) VALUES (?, ?)", runnerID, id); err != nil {
				return err
			}
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	s.notify()
	return nil
}

func (s *Service) DeleteRunner(ctx context.Context, id int64) error {
	_, err := s.db.ExecContext(ctx, "DELETE FROM runners WHERE id = ?", id)
	return err
}

// AuthRunner is a runner found by its token.
type AuthRunner struct {
	ID      int64
	ownerID *int64
	scope   string
}

// RunnerByToken checks a runner token and records that the runner is alive and how many jobs it runs at once.
func (s *Service) RunnerByToken(ctx context.Context, token string, capacity int) (*AuthRunner, error) {
	if !strings.HasPrefix(token, "pgr_") {
		return nil, httpx.Unauthorized()
	}
	var r AuthRunner
	var owner sql.NullInt64
	err := s.db.QueryRowContext(ctx, "SELECT id, owner_user_id, scope FROM runners WHERE token_hash = ?", accounts.HashSecret(token)).Scan(&r.ID, &owner, &r.scope)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.Unauthorized()
	}
	if err != nil {
		return nil, err
	}
	if owner.Valid {
		r.ownerID = &owner.Int64
	}
	if capacity < 1 {
		capacity = 1
	}
	s.db.ExecContext(ctx, "UPDATE runners SET last_seen_at = ?, capacity = ? WHERE id = ?", time.Now().Unix(), min(capacity, 64), r.ID)
	return &r, nil
}

type JobRepo struct {
	FullName string `json:"fullName"`
	CloneURL string `json:"cloneUrl"`
}

// Assignment is a job as the runner gets it. Token is the job token, shown only here.
type Assignment struct {
	ID             int64             `json:"id"`
	Token          string            `json:"token"`
	PipelineID     int64             `json:"pipelineId"`
	Name           string            `json:"name"`
	Stage          string            `json:"stage"`
	Image          string            `json:"image"`
	Script         []string          `json:"script"`
	Variables      map[string]string `json:"variables"`
	Repo           JobRepo           `json:"repo"`
	SHA            string            `json:"sha"`
	Ref            string            `json:"ref"`
	TimeoutSeconds int               `json:"timeoutSeconds"`
}

// RequestJob waits up to 25 seconds for a pending job and gives it to the runner. It returns nil when none came.
func (s *Service) RequestJob(ctx context.Context, runner *AuthRunner) (*Assignment, error) {
	deadline := time.NewTimer(PollWait)
	defer deadline.Stop()
	for {
		wake := s.waitChan()
		a, err := s.claim(ctx, runner)
		if err != nil || a != nil {
			return a, err
		}
		select {
		case <-ctx.Done():
			return nil, nil
		case <-deadline.C:
			return nil, nil
		case <-wake:
		}
	}
}

// claim takes the oldest pending job in one UPDATE, so two runners never get the same job.
// claim takes the oldest pending job this runner may build, in one UPDATE, so two runners never get
// the same job. An instance runner builds anything. Other runners build only projects their owner can
// push to: all of them, or the selected ones.
func (s *Service) claim(ctx context.Context, runner *AuthRunner) (*Assignment, error) {
	token := accounts.NewSecret("pgj_")
	now := time.Now().Unix()
	var id int64
	err := s.db.QueryRowContext(ctx, `UPDATE jobs SET state = 'running', runner_id = ?1, token_hash = ?2, started_at = ?3, last_log_at = ?3
WHERE id = (SELECT j.id FROM jobs j JOIN repos r ON r.id = j.repo_id
            WHERE j.state = 'pending' AND (?4 = 'instance' OR (`+strings.ReplaceAll(ownerCanPush, "?O", "?5")+`
              AND (?4 = 'all' OR j.repo_id IN (SELECT repo_id FROM runner_projects WHERE runner_id = ?1))))
            ORDER BY j.id LIMIT 1)
  AND state = 'pending' RETURNING id`,
		runner.ID, accounts.HashSecret(token), now, runner.scope, runner.ownerID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	a := &Assignment{ID: id, Token: token}
	var script, vars string
	var repoID int64
	err = s.db.QueryRowContext(ctx, `SELECT j.pipeline_id, j.repo_id, j.name, j.stage, j.image, j.script, j.variables, j.timeout_seconds, p.ref, p.sha
FROM jobs j JOIN pipelines p ON p.id = j.pipeline_id WHERE j.id = ?`, id).
		Scan(&a.PipelineID, &repoID, &a.Name, &a.Stage, &a.Image, &script, &vars, &a.TimeoutSeconds, &a.Ref, &a.SHA)
	if err != nil {
		return nil, err
	}
	json.Unmarshal([]byte(script), &a.Script)
	json.Unmarshal([]byte(vars), &a.Variables)
	repo, err := repos.ByID(ctx, s.db, s.dataDir, repoID)
	if err != nil {
		return nil, err
	}
	a.Repo = JobRepo{FullName: repo.Namespace + "/" + repo.Name, CloneURL: s.baseURL + "/" + repo.Namespace + "/" + repo.Name + ".git"}
	a.Variables = s.ciVariables(a, repo)
	if err := s.advance(ctx, a.PipelineID); err != nil {
		return nil, err
	}
	return a, nil
}

// ciVariables adds the predefined CI_ variables. Names follow GitLab, so existing scripts keep working.
func (s *Service) ciVariables(a *Assignment, repo *repos.Repo) map[string]string {
	v := map[string]string{}
	for k, val := range a.Variables {
		v[k] = val
	}
	refName := RefName(a.Ref)
	set := map[string]string{
		"CI": "true", "PLAINGIT": "true",
		"CI_JOB_ID": fmt.Sprint(a.ID), "CI_JOB_NAME": a.Name, "CI_JOB_STAGE": a.Stage,
		"CI_JOB_URL": s.jobURL(repo, a.ID), "CI_PIPELINE_ID": fmt.Sprint(a.PipelineID), "CI_PIPELINE_URL": s.pipelineURL(repo, a.PipelineID),
		"CI_COMMIT_SHA": a.SHA, "CI_COMMIT_SHORT_SHA": a.SHA[:min(8, len(a.SHA))], "CI_COMMIT_REF_NAME": refName,
		"CI_PROJECT_PATH": a.Repo.FullName, "CI_PROJECT_NAME": repo.Name, "CI_PROJECT_NAMESPACE": repo.Namespace,
		"CI_SERVER_URL": s.baseURL,
	}
	if strings.HasPrefix(a.Ref, "refs/tags/") {
		set["CI_COMMIT_TAG"] = refName
	} else {
		set["CI_COMMIT_BRANCH"] = refName
	}
	for k, val := range set {
		v[k] = val
	}
	return v
}

// RunningJob is a job found by its job token.
type RunningJob struct {
	ID         int64
	RepoID     int64
	PipelineID int64
}

// JobByToken accepts a job token only while its job runs.
func (s *Service) JobByToken(ctx context.Context, token string) (*RunningJob, error) {
	if !strings.HasPrefix(token, "pgj_") {
		return nil, httpx.Unauthorized()
	}
	var j RunningJob
	err := s.db.QueryRowContext(ctx, "SELECT id, repo_id, pipeline_id FROM jobs WHERE token_hash = ? AND state = 'running'", accounts.HashSecret(token)).
		Scan(&j.ID, &j.RepoID, &j.PipelineID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.Unauthorized()
	}
	return &j, err
}

// AppendLog adds output to the job log. It returns true when someone asked to cancel the job.
func (s *Service) AppendLog(ctx context.Context, job *RunningJob, chunk []byte) (bool, error) {
	var size int64
	var cancel bool
	if err := s.db.QueryRowContext(ctx, "SELECT log_size, cancel_requested FROM jobs WHERE id = ?", job.ID).Scan(&size, &cancel); err != nil {
		return false, err
	}
	if size+int64(len(chunk)) > maxLogBytes {
		chunk = nil
	}
	if len(chunk) > 0 {
		if err := os.MkdirAll(filepath.Join(s.dataDir, "logs"), 0o755); err != nil {
			return false, err
		}
		f, err := os.OpenFile(s.logPath(job.ID), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
		if err != nil {
			return false, err
		}
		_, err = f.Write(chunk)
		f.Close()
		if err != nil {
			return false, err
		}
	}
	_, err := s.db.ExecContext(ctx, "UPDATE jobs SET log_size = log_size + ?, last_log_at = ? WHERE id = ?", len(chunk), time.Now().Unix(), job.ID)
	return cancel, err
}

// ReadLog returns the log from a byte offset, and the job state, so a reader can follow a running job.
func (s *Service) ReadLog(ctx context.Context, repoID, jobID, offset int64) ([]byte, string, error) {
	j, err := s.GetJob(ctx, repoID, jobID)
	if err != nil {
		return nil, "", err
	}
	data, err := os.ReadFile(s.logPath(jobID))
	if errors.Is(err, os.ErrNotExist) {
		return []byte{}, j.State, nil
	}
	if err != nil {
		return nil, "", err
	}
	if offset < 0 || offset > int64(len(data)) {
		offset = int64(len(data))
	}
	return data[offset:], j.State, nil
}

type FinishInput struct {
	State    string `json:"state"`
	ExitCode int    `json:"exitCode"`
}

func (s *Service) Finish(ctx context.Context, job *RunningJob, in FinishInput) error {
	if in.State != "success" && in.State != "failed" && in.State != "canceled" {
		return httpx.BadRequest("state must be success, failed or canceled")
	}
	// Clearing token_hash ends the job token, including its git read access.
	if _, err := s.db.ExecContext(ctx, "UPDATE jobs SET state = ?, exit_code = ?, finished_at = ?, token_hash = NULL WHERE id = ? AND state = 'running'",
		in.State, in.ExitCode, time.Now().Unix(), job.ID); err != nil {
		return err
	}
	return s.advance(ctx, job.PipelineID)
}

// Sweep fails jobs that ran past their timeout, or whose runner went quiet for 10 minutes.
func (s *Service) Sweep(ctx context.Context) {
	now := time.Now().Unix()
	rows, err := s.db.QueryContext(ctx, `SELECT j.id, j.pipeline_id FROM jobs j LEFT JOIN runners r ON r.id = j.runner_id
WHERE j.state = 'running' AND (j.started_at + j.timeout_seconds + 60 < ?1 OR (COALESCE(j.last_log_at, j.started_at) < ?1 - 600 AND COALESCE(r.last_seen_at, 0) < ?1 - 120))`, now)
	if err != nil {
		return
	}
	type stuck struct{ id, pipeline int64 }
	var list []stuck
	for rows.Next() {
		var st stuck
		rows.Scan(&st.id, &st.pipeline)
		list = append(list, st)
	}
	rows.Close()
	for _, st := range list {
		job := &RunningJob{ID: st.id, PipelineID: st.pipeline}
		s.AppendLog(ctx, job, []byte("\nThe job timed out or its runner stopped responding.\n"))
		s.Finish(ctx, job, FinishInput{State: "failed", ExitCode: -1})
	}
}

// SweepLoop runs Sweep every 30 seconds until ctx ends.
func (s *Service) SweepLoop(ctx context.Context) {
	t := time.NewTicker(30 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			s.Sweep(ctx)
		}
	}
}
