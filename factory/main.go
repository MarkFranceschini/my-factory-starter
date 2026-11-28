// The factory: a loop around one coding agent. Each pass, the agent writes
// the plan from the seed if there is none, or does the plan's next task and
// marks it done. The factory commits the target's work and stops when the
// agent's result says the plan is complete. The seed and the plan are files;
// the factory never reads the plan.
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

// result is what the agent answers with: the last line of its answer that
// is JSON.
type result struct {
	Complete bool   `json:"complete"`
	Task     string `json:"task"`
}

func main() {
	seed := flag.String("seed", "", "the seed file that says what to build")
	target := flag.String("target", "", "the folder to build in")
	harness := flag.String("harness", "pi", "the coding agent to run")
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
	plan := filepath.Join(targetPath, ".factory", "plan.md")

	for {
		r, err := pass(*harness, targetPath, seedPath, plan)
		if err != nil {
			die(err.Error())
		}
		if err := commit(targetPath, r); err != nil {
			die(err.Error())
		}
		if r.Complete || !*all {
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

// pass runs the agent once, in the target, and reads its result.
func pass(harness, target, seed, plan string) (result, error) {
	prompt := fmt.Sprintf(`The seed, which says what to build, is %s
The plan is %s

If there is no plan yet, read the seed and write the plan: the work broken into a few small tasks, in order, as a checklist of "- [ ] task" lines. Don't build anything in this pass.
Otherwise read the plan, do the first task that isn't done, in real code in the current folder, and mark it done in the plan by changing its "[ ]" to "[x]". Do only that one task. Don't commit: the factory commits your work.

End your answer with your result: one line of JSON, alone on the last line, with the field "complete" true if every task in the plan is done and false otherwise, and "task" naming the task you did, if any. For example:
{"complete": false, "task": "set up the project"}
`, seed, plan)

	cmd := exec.Command(harness, "-p", prompt)
	cmd.Dir = target
	var answer bytes.Buffer
	cmd.Stdout = io.MultiWriter(os.Stdout, &answer)
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		return result{}, fmt.Errorf("could not run the agent: %w", err)
	}
	return readResult(answer.String())
}

// readResult finds the last line of the answer that is JSON.
func readResult(answer string) (result, error) {
	lines := strings.Split(strings.TrimSpace(answer), "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		var r result
		if json.Unmarshal([]byte(lines[i]), &r) == nil {
			return r, nil
		}
	}
	return result{}, fmt.Errorf("could not read the agent's result")
}

// commit records the target's work and plan, and nothing else in the
// repository, in one commit. Nothing changed means no commit.
func commit(target string, r result) error {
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
	message := r.Task
	if message == "" {
		message = "Update the plan"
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
