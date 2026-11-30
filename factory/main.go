// The factory: a loop around three machines. A planner keeps the plan, a
// doer does one task a pass, and a validator checks the doer's work.
// Findings go back to the doer, which tries again, and a pass gives up
// after a set number of attempts. The factory commits the work, then the
// planner marks the task done and says whether the plan is complete.
//
// Each machine is a folder in machines/, the configuration of the harness
// that runs it: its AGENTS.md says what the machine is and how it works,
// machine.json names its harness and model, and its login sits beside
// them, out of Git. The factory holds no instructions of its own for any
// machine. It tells each one the situation: where the seed and the plan
// are, the work to check, the findings, and the fields its result must
// have. The seed and the plan are files; the factory never reads the plan.
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// result is what a machine answers with: the last line of its answer that
// is JSON. The planner fills in "complete", the doer "task", and the
// validator "satisfied" and "findings".
type result struct {
	Complete  bool     `json:"complete"`
	Task      string   `json:"task"`
	Satisfied bool     `json:"satisfied"`
	Findings  []string `json:"findings"`
}

// machine is one of the three, read from its folder in machines/.
type machine struct {
	name    string
	dir     string
	harness string // pi, unless machine.json names another
	model   string // passed to the harness when machine.json names one
}

// job is everything a pass needs to know.
type job struct {
	planner, doer, validator machine
	target, seed, plan       string
	attempts                 int
}

func main() {
	seed := flag.String("seed", "", "the seed file that says what to build")
	target := flag.String("target", "", "the folder to build in")
	attempts := flag.Int("attempts", 3, "how many attempts a pass gets before it gives up")
	all := flag.Bool("all", false, "keep going until the plan is complete")
	flag.Parse()

	if *target == "" {
		die("a target is required")
	}
	if _, err := os.Stat(*seed); *seed == "" || err != nil {
		die("there is no seed")
	}
	seedPath, _ := filepath.Abs(*seed)
	targetPath, _ := filepath.Abs(*target)

	j := job{target: targetPath, seed: seedPath, attempts: *attempts}
	j.plan = filepath.Join(targetPath, ".factory", "plan.md")
	j.planner, j.doer, j.validator = loadMachine("planner"), loadMachine("doer"), loadMachine("validator")
	for _, m := range []machine{j.planner, j.doer, j.validator} {
		if err := m.signedIn(); err != nil {
			die(err.Error())
		}
	}

	if err := prepare(targetPath); err != nil {
		die(err.Error())
	}
	for {
		complete, err := pass(j)
		if err != nil {
			die(err.Error())
		}
		if complete || !*all {
			break
		}
	}
	if *all {
		fmt.Println("factory stopped")
	}
}

// machinesDir is machines/ in the factory's folder: the executable is
// built into .build/ inside it.
func machinesDir() string {
	exe, _ := os.Executable()
	exe, _ = filepath.EvalSymlinks(exe)
	return filepath.Join(filepath.Dir(filepath.Dir(exe)), "machines")
}

// loadMachine reads a machine's folder: machine.json names its harness
// and model; without one, the machine runs pi.
func loadMachine(name string) machine {
	m := machine{name: name, dir: filepath.Join(machinesDir(), name), harness: "pi"}
	var config struct {
		Harness string `json:"harness"`
		Model   string `json:"model"`
	}
	if text, err := os.ReadFile(filepath.Join(m.dir, "machine.json")); err == nil {
		json.Unmarshal(text, &config)
	}
	if config.Harness != "" {
		m.harness = config.Harness
	}
	m.model = config.Model
	return m
}

// kind is the harness's family, which decides how it is pointed at the
// machine's folder: claude, codex, or pi and anything run like it.
func (m machine) kind() string {
	switch filepath.Base(m.harness) {
	case "claude", "codex":
		return filepath.Base(m.harness)
	}
	return "pi"
}

// login is the file a harness keeps its login in.
func (m machine) login() string {
	if m.kind() == "claude" {
		return filepath.Join(m.dir, ".credentials.json")
	}
	return filepath.Join(m.dir, "auth.json")
}

// keyVariable is the environment variable holding the API key for the
// machine's provider: the part of its model before the slash, or the
// harness's own when the model names none.
func (m machine) keyVariable() string {
	provider, _, found := strings.Cut(m.model, "/")
	if !found {
		switch m.kind() {
		case "claude":
			return "ANTHROPIC_API_KEY"
		case "codex":
			return "CODEX_API_KEY"
		}
		return "PI_API_KEY"
	}
	switch provider {
	case "google":
		return "GEMINI_API_KEY"
	case "openai-codex":
		return "CODEX_API_KEY"
	}
	return strings.ToUpper(strings.ReplaceAll(provider, "-", "_")) + "_API_KEY"
}

// signedIn checks the machine has its own login, or its provider's API
// key in the environment. Claude Code on a Mac keeps its login in the
// Keychain, not in a file, so a token from `claude setup-token` counts too.
func (m machine) signedIn() error {
	if _, err := os.Stat(m.login()); err == nil {
		return nil
	}
	if os.Getenv(m.keyVariable()) != "" {
		return nil
	}
	if m.kind() == "claude" && os.Getenv("CLAUDE_CODE_OAUTH_TOKEN") != "" {
		return nil
	}
	return fmt.Errorf("the %s cannot sign in: there is no %s in %s and no %s in the environment", m.name, filepath.Base(m.login()), m.dir, m.keyVariable())
}

// command is the harness, pointed at the machine's folder and at nothing
// else, with the prompt on its standard input.
func (m machine) command(target, prompt string) *exec.Cmd {
	var args []string
	var env string
	switch m.kind() {
	case "claude":
		args = []string{"-p", "--setting-sources", "user"}
		if m.model != "" {
			args = append(args, "--model", m.model)
		}
		env = "CLAUDE_CONFIG_DIR=" + m.dir
	case "codex":
		args = []string{"exec"}
		if m.model != "" {
			args = append(args, "-m", m.model)
		}
		env = "CODEX_HOME=" + m.dir
	default:
		args = []string{"-p", "--no-session", "--no-context-files"}
		if agents := filepath.Join(m.dir, "AGENTS.md"); exists(agents) {
			args = append(args, "--append-system-prompt", agents)
		}
		if m.model != "" {
			args = append(args, "--model", m.model)
		}
		env = "PI_CODING_AGENT_DIR=" + m.dir
	}
	cmd := exec.Command(m.harness, args...)
	cmd.Dir = target
	cmd.Env = append(os.Environ(), env)
	cmd.Stdin = strings.NewReader(prompt)
	return cmd
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// prepare makes sure the target exists and is in a Git repository.
func prepare(target string) error {
	if err := os.MkdirAll(target, 0o755); err != nil {
		return err
	}
	if _, err := git(target, "rev-parse", "--show-toplevel"); err != nil {
		_, err = git(target, "init", "-q")
		return err
	}
	return nil
}

// pass asks the planner for the plan, has the doer do one task until the
// validator is satisfied, commits the work, and has the planner record it.
// It says whether the planner found the plan complete.
func pass(j job) (bool, error) {
	hadPlan := exists(j.plan)

	situation := "Say whether the plan is complete."
	if !hadPlan {
		situation = "There is no plan yet: write it from the seed."
	}
	say("planner", situation)
	r, err := run(j.planner, j.target, plannerPrompt(j, situation))
	if err != nil {
		return false, err
	}
	if !hadPlan {
		return r.Complete, commit(j.target, "Write the plan")
	}
	if r.Complete {
		return true, nil
	}

	task, err := attempt(j)
	if err != nil {
		return false, err
	}
	if task == "" {
		task = "Do the next task"
	}
	if err := commit(j.target, task); err != nil {
		return false, err
	}
	say("factory", "committed: "+task)

	situation = fmt.Sprintf("The doer has done the task %q and its work is committed: mark that task done in the plan.", task)
	say("planner", situation)
	r, err = run(j.planner, j.target, plannerPrompt(j, situation))
	if err != nil {
		return false, err
	}
	return r.Complete, commit(j.target, "Update the plan")
}

// attempt has the doer work and the validator decide, until the validator
// is satisfied or the attempts run out. It returns the task the doer did.
func attempt(j job) (string, error) {
	var findings []string
	for i := 0; i < j.attempts; i++ {
		say("doer", fmt.Sprintf("attempt %d of %d", i+1, j.attempts))
		d, err := run(j.doer, j.target, doerPrompt(j, findings))
		if err != nil {
			return "", err
		}
		if _, err := git(j.target, "add", "-A", "--", "."); err != nil {
			return "", err
		}
		changed, err := git(j.target, "diff", "--cached", "--name-only", "--relative", "--", ".")
		if err != nil {
			return "", err
		}
		say("validator", "checking the staged work")
		v, err := run(j.validator, j.target, validatorPrompt(j, changed))
		if err != nil {
			return "", err
		}
		if v.Satisfied {
			return d.Task, nil
		}
		findings = v.Findings
	}
	return "", fmt.Errorf("the pass hit its limit of %d attempts; the work is left in the target", j.attempts)
}

// The prompts say what the situation is, not what the machine is: that is
// the machine's own AGENTS.md.

func plannerPrompt(j job, situation string) string {
	return fmt.Sprintf(`The seed, which says what to build, is %s
The plan is %s

%s

End your answer with your result: one line of JSON, alone on the last line, with the field "complete" true if every task in the plan is done and false otherwise. For example:
{"complete": false}
`, j.seed, j.plan, situation)
}

func doerPrompt(j job, findings []string) string {
	var retry string
	if len(findings) > 0 {
		retry = fmt.Sprintf(`The validator was not satisfied with your last attempt. Its findings:
- %s

`, strings.Join(findings, "\n- "))
	}
	return fmt.Sprintf(`The seed, which says what to build, is %s
The plan is %s

Do the first task in the plan that isn't done, in the current folder.

%sEnd your answer with your result: one line of JSON, alone on the last line, with the field "task" naming the task you did. For example:
{"task": "set up the project"}
`, j.seed, j.plan, retry)
}

func validatorPrompt(j job, changed string) string {
	files := "- " + strings.Join(strings.Fields(changed), "\n- ")
	return fmt.Sprintf(`The seed, which says what to build, is %s
The plan is %s

The doer's work is staged in the current folder. These files changed:
%s

End your answer with your result: one line of JSON, alone on the last line, with the field "satisfied" true if the work is good enough, and "findings", a list of short strings saying what must change, empty when satisfied. For example:
{"satisfied": false, "findings": ["the board logic has no unit tests"]}
`, j.seed, j.plan, files)
}

// say tells whoever is watching what the factory is about to do.
func say(who, what string) {
	fmt.Printf("\n[%s] %s\n", who, what)
}

// run runs a machine once, in the target, and reads its result.
func run(m machine, target, prompt string) (result, error) {
	cmd := m.command(target, prompt)
	var answer bytes.Buffer
	cmd.Stdout = io.MultiWriter(os.Stdout, &answer)
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		return result{}, fmt.Errorf("could not run the %s: %w", m.name, err)
	}
	r, ok := readResult(answer.String())
	if !ok {
		return result{}, fmt.Errorf("could not read the %s's result", m.name)
	}
	return r, nil
}

// readResult finds the last line of the answer that is JSON.
func readResult(answer string) (result, bool) {
	lines := strings.Split(strings.TrimSpace(answer), "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		var r result
		if json.Unmarshal([]byte(lines[i]), &r) == nil {
			return r, true
		}
	}
	return result{}, false
}

// commit records the target's work and plan, and nothing else in the
// repository, in one commit. Nothing changed means no commit.
func commit(target, message string) error {
	status, err := git(target, "status", "--porcelain", "--", ".")
	if err != nil {
		return err
	}
	if strings.TrimSpace(status) == "" {
		return nil
	}
	if _, err := git(target, "add", "-A", "--", "."); err != nil {
		return err
	}
	_, err = git(target, "commit", "-q", "-m", message, "--", ".")
	return err
}

func git(dir string, args ...string) (string, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("git %s: %w\n%s", strings.Join(args, " "), err, out)
	}
	return string(out), nil
}

func die(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}
