package pipelines

import (
	"strings"
	"testing"
)

func TestParseConfig(t *testing.T) {
	cfg, err := ParseConfig([]byte(`
image: alpine:3.22
variables:
  PORT: 8080
.template:
  script: echo hidden
build:
  stage: build
  script: make
test:
  script: [go test ./..., go vet ./...]
  only: main
`))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Image != "alpine:3.22" || cfg.Variables["PORT"] != "8080" {
		t.Fatalf("settings: %+v", cfg)
	}
	if len(cfg.Jobs) != 2 {
		t.Fatalf("%d jobs, want 2 (templates do not run)", len(cfg.Jobs))
	}
	test := cfg.Jobs[1]
	if test.Stage != "test" || len(test.Script) != 2 || !test.Runs("main") || test.Runs("dev") {
		t.Fatalf("test job: %+v", test)
	}

	bad := map[string]string{
		"job: {stage: build}":                    "needs a script",
		"job: {stage: nope, script: x}":          "not in stages",
		"stages: [a]\njob: {script: x}":          "not in stages",
		"just text":                              "map of jobs",
		"variables: {1bad: x}\njob: {script: x}": "variable name",
	}
	for src, want := range bad {
		if _, err := ParseConfig([]byte(src)); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("ParseConfig(%q) error %v, want it to mention %q", src, err, want)
		}
	}
}
