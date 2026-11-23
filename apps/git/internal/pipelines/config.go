package pipelines

import (
	"fmt"
	"regexp"
	"slices"
	"strings"

	"gopkg.in/yaml.v3"
)

// ConfigFile is read from the root of the commit that started the pipeline.
const ConfigFile = ".plaingit-ci.yml"

var defaultStages = []string{"build", "test", "deploy"}

const maxJobs = 50

type JobSpec struct {
	Name      string
	Stage     string
	Image     string
	Script    []string
	Variables map[string]string
	Only      []string
}

type Config struct {
	Stages    []string
	Variables map[string]string
	Image     string
	Jobs      []JobSpec
}

// These top-level keys are settings, not jobs.
var reservedKeys = map[string]bool{"stages": true, "variables": true, "default": true, "image": true, "workflow": true, "include": true}

var jobName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9 _./:-]{0,62}$`)

// ParseConfig reads a GitLab CI style file. Keys that start with a dot are templates and do not run.
func ParseConfig(src []byte) (*Config, error) {
	var root yaml.Node
	if err := yaml.Unmarshal(src, &root); err != nil {
		return nil, fmt.Errorf("%s is not valid YAML: %v", ConfigFile, err)
	}
	if len(root.Content) == 0 {
		return nil, fmt.Errorf("%s is empty", ConfigFile)
	}
	doc := root.Content[0]
	if doc.Kind != yaml.MappingNode {
		return nil, fmt.Errorf("%s must be a map of jobs", ConfigFile)
	}
	cfg := &Config{Stages: defaultStages, Variables: map[string]string{}}
	for i := 0; i+1 < len(doc.Content); i += 2 {
		key, val := doc.Content[i].Value, doc.Content[i+1]
		switch key {
		case "stages":
			var stages []string
			if err := val.Decode(&stages); err != nil || len(stages) == 0 {
				return nil, fmt.Errorf("stages must be a list of names")
			}
			cfg.Stages = stages
		case "variables":
			vars, err := decodeVariables(val)
			if err != nil {
				return nil, err
			}
			cfg.Variables = vars
		case "image":
			cfg.Image = val.Value
		case "default":
			var d struct{ Image string }
			if err := val.Decode(&d); err != nil {
				return nil, fmt.Errorf("default must be a map")
			}
			cfg.Image = d.Image
		}
		if reservedKeys[key] || strings.HasPrefix(key, ".") {
			continue
		}
		job, err := decodeJob(key, val)
		if err != nil {
			return nil, err
		}
		cfg.Jobs = append(cfg.Jobs, job)
	}
	if len(cfg.Jobs) == 0 {
		return nil, fmt.Errorf("%s has no jobs", ConfigFile)
	}
	if len(cfg.Jobs) > maxJobs {
		return nil, fmt.Errorf("%s has more than %d jobs", ConfigFile, maxJobs)
	}
	for _, j := range cfg.Jobs {
		if !slices.Contains(cfg.Stages, j.Stage) {
			return nil, fmt.Errorf("job %q uses stage %q, which is not in stages", j.Name, j.Stage)
		}
	}
	return cfg, nil
}

func decodeJob(name string, n *yaml.Node) (JobSpec, error) {
	if !jobName.MatchString(name) {
		return JobSpec{}, fmt.Errorf("job name %q can use letters, digits, spaces and . _ / : -", name)
	}
	if n.Kind != yaml.MappingNode {
		return JobSpec{}, fmt.Errorf("job %q must be a map with a script", name)
	}
	var raw struct {
		Stage     string
		Image     string
		Script    yaml.Node
		Variables yaml.Node
		Only      yaml.Node
	}
	if err := n.Decode(&raw); err != nil {
		return JobSpec{}, fmt.Errorf("job %q: %v", name, err)
	}
	job := JobSpec{Name: name, Stage: raw.Stage, Image: raw.Image, Variables: map[string]string{}}
	if job.Stage == "" {
		job.Stage = "test"
	}
	var err error
	if job.Script, err = stringList(&raw.Script); err != nil || len(job.Script) == 0 {
		return JobSpec{}, fmt.Errorf("job %q needs a script: one command or a list of commands", name)
	}
	if raw.Variables.Kind != 0 {
		if job.Variables, err = decodeVariables(&raw.Variables); err != nil {
			return JobSpec{}, err
		}
	}
	if raw.Only.Kind != 0 {
		if job.Only, err = stringList(&raw.Only); err != nil {
			return JobSpec{}, fmt.Errorf("job %q: only must be a branch name or a list of them", name)
		}
	}
	return job, nil
}

// stringList accepts one string or a list of strings, like GitLab does for script.
func stringList(n *yaml.Node) ([]string, error) {
	switch n.Kind {
	case yaml.ScalarNode:
		return []string{n.Value}, nil
	case yaml.SequenceNode:
		out := []string{}
		for _, c := range n.Content {
			if c.Kind != yaml.ScalarNode {
				return nil, fmt.Errorf("expected text")
			}
			out = append(out, c.Value)
		}
		return out, nil
	}
	return nil, fmt.Errorf("expected text or a list")
}

var varName = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

// decodeVariables keeps values as text, so `PORT: 8080` stays "8080".
func decodeVariables(n *yaml.Node) (map[string]string, error) {
	if n.Kind != yaml.MappingNode {
		return nil, fmt.Errorf("variables must be a map of names to values")
	}
	out := map[string]string{}
	for i := 0; i+1 < len(n.Content); i += 2 {
		k, v := n.Content[i].Value, n.Content[i+1]
		if !varName.MatchString(k) {
			return nil, fmt.Errorf("variable name %q can use letters, digits and _", k)
		}
		if v.Kind != yaml.ScalarNode {
			return nil, fmt.Errorf("variable %q must be text", k)
		}
		out[k] = v.Value
	}
	return out, nil
}

// Runs reports if the job runs for this ref. "only" matches branch or tag names.
func (j JobSpec) Runs(refName string) bool {
	return len(j.Only) == 0 || slices.Contains(j.Only, refName)
}
