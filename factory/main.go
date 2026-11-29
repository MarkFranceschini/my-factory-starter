// The factory: a loop around three machines. A planner keeps the plan, a
// doer does one task a pass, and a validator checks the doer's work through
// a chosen lens. Findings go back to the doer, which tries again, and a pass
// gives up after a set number of attempts. The factory commits the work,
// then the planner marks the task done and says whether the plan is
// complete. The seed and the plan are files; the factory never reads the
// plan.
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

// machine is one of the three, and the harness that runs it.
type machine struct {
	name    string
	harness string
}

// job is everything a pass needs to know.
type job struct {
	planner, doer, validator machine
	target, seed, plan       string
	lenses                   []string // the validator looks once through each
	attempts                 int
}

// findings is what a validator found, looking through one lens.
type findings struct {
	lens  string
	items []string
}

func main() {
	seed := flag.String("seed", "", "the seed file that says what to build")
	target := flag.String("target", "", "the folder to build in")
	planner := flag.String("planner", "pi", "the harness that runs the planner")
	doer := flag.String("doer", "pi", "the harness that runs the doer")
	validator := flag.String("validator", "pi", "the harness that runs the validator")
	lens := flag.String("lens", "testability", "what the validator looks for; several, separated by commas, are checked in turn")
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
	if err := prepare(targetPath); err != nil {
		die(err.Error())
	}
	j := job{
		planner:   machine{"planner", *planner},
		doer:      machine{"doer", *doer},
		validator: machine{"validator", *validator},
		target:    targetPath,
		seed:      seedPath,
		plan:      filepath.Join(targetPath, ".factory", "plan.md"),
		lenses:    strings.Split(*lens, ","),
		attempts:  *attempts,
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
	_, err := os.Stat(j.plan)
	hadPlan := err == nil

	r, err := run(j.planner, j.target, plannerPrompt(j, ""))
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

	r, err = run(j.planner, j.target, plannerPrompt(j, task))
	if err != nil {
		return false, err
	}
	return r.Complete, commit(j.target, "Update the plan")
}

// attempt has the doer work and the validator decide, once through each
// lens, until every lens is satisfied or the attempts run out. It returns
// the task the doer did.
func attempt(j job) (string, error) {
	var found []findings
	for i := 0; i < j.attempts; i++ {
		d, err := run(j.doer, j.target, doerPrompt(j, found))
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
		found = nil
		for _, lens := range j.lenses {
			v, err := run(j.validator, j.target, validatorPrompt(j, lens, changed))
			if err != nil {
				return "", err
			}
			if !v.Satisfied {
				found = append(found, findings{lens, v.Findings})
			}
		}
		if len(found) == 0 {
			return d.Task, nil
		}
	}
	return "", fmt.Errorf("the pass hit its limit of %d attempts; the work is left in the target", j.attempts)
}

func plannerPrompt(j job, committed string) string {
	var record string
	if committed != "" {
		record = fmt.Sprintf(`The doer has done the task %q and its work is committed. Mark that task done in the plan, and any subtasks under it, by changing "[ ]" to "[x]". Change nothing else.`, committed)
	}
	return fmt.Sprintf(`You are the planner. You keep the plan.
The seed, which says what to build, is %s
The plan is %s

If there is no plan yet, read the seed and write the plan: the work broken into a few small tasks, in order, as a checklist of "- [ ] task" lines.
%s
Don't do any task yourself and don't commit.

End your answer with your result: one line of JSON, alone on the last line, with the field "complete" true if every task in the plan is done and false otherwise. For example:
{"complete": false}
`, j.seed, j.plan, record)
}

func doerPrompt(j job, found []findings) string {
	var retry string
	for _, f := range found {
		retry += fmt.Sprintf(`
The validator looked at your last attempt through the lens of %s and was not satisfied. Its findings:
- %s
`, f.lens, strings.Join(f.items, "\n- "))
	}
	if retry != "" {
		retry += `Record each finding as a subtask of the task in progress: an indented "  - [ ] finding" line under it. Then fix them all, and mark each subtask done.
`
	}
	return fmt.Sprintf(`You are the doer. You do one task of the plan.
The seed, which says what to build, is %s
The plan is %s

Read the plan and do the first task that isn't done, in real code in the current folder. Do only that one task. Work only in the current folder: don't change, stage, unstage or delete anything outside it, whatever you find there. Don't mark the task done: the planner does that once your work is committed. Don't commit: the factory commits your work.
%s
End your answer with your result: one line of JSON, alone on the last line, with the field "task" naming the task you did. For example:
{"task": "set up the project"}
`, j.seed, j.plan, retry)
}

func validatorPrompt(j job, lens, changed string) string {
	files := "- " + strings.Join(strings.Fields(changed), "\n- ")
	return fmt.Sprintf(`You are the validator. Look at the work the doer just did, through one lens only: %s.
The seed, which says what to build, is %s
The plan is %s

The work is staged in the current folder. These files changed:
%s
See the changes with "git diff --cached -- ." in the current folder. Judge only this folder: anything elsewhere in the repository is not the doer's work and not yours to report. Change neither the plan nor the work, write no files and don't commit.

End your answer with your result: one line of JSON, alone on the last line, with the field "satisfied" true if the work is good enough through that lens, and "findings", a list of short strings saying what must change, empty when satisfied. For example:
{"satisfied": false, "findings": ["the board logic has no unit tests"]}
`, lens, j.seed, j.plan, files)
}

// run runs a machine once, in the target, and reads its result. The
// prompt goes in on standard input, the way pi, claude and codex all read
// it in print mode, so its size is never a command-line problem.
func run(m machine, target, prompt string) (result, error) {
	cmd := exec.Command(m.harness, "-p")
	cmd.Dir = target
	cmd.Stdin = strings.NewReader(prompt)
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
