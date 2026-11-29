package steps

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/cucumber/godog"
)

// world is what one example sets up, in a temporary folder of its own.
type world struct {
	dir     string // the example's folder, removed when it ends
	factory string // the copy of the factory's entry point
	repo    string // a test Git repository; the target lives inside it
	target  string // the target, as given on the command line
	seed    string // the seed file

	noSeed    bool   // leave --seed out of the next run
	noTarget  bool   // leave --target out of the next run
	noHarness bool   // leave the machines' harnesses out of the next run
	lens      string // --lens for the next run, if chosen
	attempts  string // --attempts for the next run, if chosen
	output    string // what the last run printed, stdout and stderr together
	exit      int    // and how it ended
	start     string // the repository's HEAD before the last run
	trees     map[string]string
	unrelated string // the factory's files and unrelated changes, as they were
}

func InitializeScenario(sc *godog.ScenarioContext) {
	w := &world{trees: map[string]string{}}

	sc.Before(func(ctx context.Context, _ *godog.Scenario) (context.Context, error) {
		dir, err := os.MkdirTemp("", "factory-example-")
		if err != nil {
			return ctx, err
		}
		w.dir = dir
		// Git in the examples must never sign or prompt.
		gitconfig := filepath.Join(dir, "gitconfig")
		err = os.WriteFile(gitconfig, []byte("[user]\n\tname = Example\n\temail = example@test\n[commit]\n\tgpgsign = false\n"), 0o644)
		os.Setenv("GIT_CONFIG_GLOBAL", gitconfig)
		return ctx, err
	})
	sc.After(func(ctx context.Context, _ *godog.Scenario, _ error) (context.Context, error) {
		return ctx, os.RemoveAll(w.dir)
	})

	// Background
	sc.Step(`^a copy of the factory$`, w.aCopyOfTheFactory)
	sc.Step(`^a new target$`, w.aNewTarget)
	sc.Step(`^a seed describing a game of Tetris$`, w.aSeedDescribingTetris)
	sc.Step(`^the planner plans the tasks alpha and beta$`, w.thePlannerPlansAlphaAndBeta)
	sc.Step(`^the doer does the next task in the plan$`, w.theDoerDoesTheNextTask)
	sc.Step(`^the validator is always satisfied$`, w.theValidatorIsAlwaysSatisfied)
	sc.Step(`^the factory has staged and unstaged changes$`, w.theFactoryHasStagedAndUnstagedChanges)

	// Given
	sc.Step(`^no seed is chosen$`, w.noSeedIsChosen)
	sc.Step(`^no target is chosen$`, w.noTargetIsChosen)
	sc.Step(`^no harness is chosen$`, w.noHarnessIsChosen)
	sc.Step(`^the seed has been deleted$`, w.theSeedHasBeenDeleted)
	sc.Step(`^the target folder does not exist$`, w.theTargetFolderDoesNotExist)
	sc.Step(`^the target is outside any Git repository$`, w.theTargetIsOutsideAnyGitRepository)
	sc.Step(`^no plan$`, w.noPlan)
	sc.Step(`^a plan with three tasks, none of them done$`, w.aPlanWithThreeTasksNoneDone)
	sc.Step(`^a plan whose first task is done$`, w.aPlanWhoseFirstTaskIsDone)
	sc.Step(`^a plan in which every task is done$`, w.aPlanInWhichEveryTaskIsDone)
	sc.Step(`^the doer cannot be run$`, w.theDoerCannotBeRun)
	sc.Step(`^the doer writes a file called (\S+)$`, w.theDoerWritesAFileCalled)
	sc.Step(`^the validator says "([^"]*)" before its result$`, w.theValidatorSaysBeforeItsResult)
	sc.Step(`^the validator answers in prose, with no result$`, w.theValidatorAnswersInProse)
	sc.Step(`^the validator is never satisfied$`, w.theValidatorIsNeverSatisfied)
	sc.Step(`^the validator is not satisfied the first time$`, w.theValidatorIsNotSatisfiedTheFirstTime)
	sc.Step(`^the validator's lens is (\S+)$`, w.theValidatorsLensIs)
	sc.Step(`^the factory allows at most three attempts per pass$`, w.theFactoryAllowsAtMostThreeAttempts)
	sc.Step(`^the planner keeps its plan in prose$`, w.thePlanIsKeptInProse)
	sc.Step(`^the doer keeps its plan in prose$`, w.thePlanIsKeptInProse)

	// When
	sc.Step(`^the factory runs one pass$`, w.theFactoryRunsOnePass)
	sc.Step(`^the factory runs to completion$`, w.theFactoryRunsToCompletion)
	sc.Step(`^the factory builds the target "([^"]*)" to completion$`, w.theFactoryBuildsTheTargetToCompletion)
	sc.Step(`^the factory builds the same target using its absolute path$`, w.theFactoryBuildsTheSameTargetUsingItsAbsolutePath)

	// Then: what the factory reported
	sc.Step(`^it reports that there is no seed$`, w.itReportsThatThereIsNoSeed)
	sc.Step(`^it reports that a target is required$`, w.itReportsThatATargetIsRequired)
	sc.Step(`^it reports that it could not run the (planner|doer|validator)$`, w.itReportsThatItCouldNotRunTheMachine)
	sc.Step(`^it reports that it could not read the (planner|doer|validator)'s result$`, w.itReportsThatItCouldNotReadTheMachinesResult)
	sc.Step(`^it reports that the pass hit its limit$`, w.itReportsThatThePassHitItsLimit)
	sc.Step(`^the factory has stopped$`, w.theFactoryHasStopped)

	// Then: the machines
	sc.Step(`^pi has been called$`, w.piHasBeenCalled)
	sc.Step(`^pi has not been called$`, w.piHasNotBeenCalled)
	sc.Step(`^the doer's chosen harness has been called$`, w.theDoersChosenHarnessHasBeenCalled)
	sc.Step(`^no agent has been called$`, w.noAgentHasBeenCalled)
	sc.Step(`^the doer has not been called$`, w.theDoerHasNotBeenCalled)
	sc.Step(`^the doer has been called (once|twice|three times)$`, w.theDoerHasBeenCalled)
	sc.Step(`^the doer was pointed at the plan and at the seed$`, w.theDoerWasPointedAtThePlanAndAtTheSeed)
	sc.Step(`^the planner was asked for a result with the field "([^"]*)"$`, w.thePlannerWasAskedForAResultWithTheField)
	sc.Step(`^the validator was asked for a result with the fields "([^"]*)" and "([^"]*)"$`, w.theValidatorWasAskedForAResultWithTheFields)
	sc.Step(`^the validator was given "([^"]*)"$`, w.theValidatorWasGiven)
	sc.Step(`^the validator was given the work for the second task$`, w.theValidatorWasGivenTheWorkForTheSecondTask)
	sc.Step(`^it was not given the work for the first task$`, w.itWasNotGivenTheWorkForTheFirstTask)
	sc.Step(`^the doer was given the validator's findings$`, w.theDoerWasGivenTheValidatorsFindings)

	// Then: the plan
	sc.Step(`^there is a plan$`, w.thereIsAPlan)
	sc.Step(`^there is no plan$`, w.thereIsNoPlan)
	sc.Step(`^the plan is \.factory/plan\.md in the target$`, w.thereIsAPlan)
	sc.Step(`^there is no plan in the factory's folder$`, w.thereIsNoPlanInTheFactorysFolder)
	sc.Step(`^the plan has the tasks "([^"]*)" and "([^"]*)", and no others$`, w.thePlanHasTheTasksAndNoOthers)
	sc.Step(`^the plan still has those three tasks$`, w.thePlanStillHasThoseThreeTasks)
	sc.Step(`^the plan shows the first task as done$`, w.thePlanShowsTheFirstTaskAsDone)
	sc.Step(`^the plan shows the other two as not done$`, w.thePlanShowsTheOtherTwoAsNotDone)
	sc.Step(`^the plan shows the first two tasks as done$`, w.thePlanShowsTheFirstTwoTasksAsDone)
	sc.Step(`^the plan shows every task as done$`, w.thePlanShowsEveryTaskAsDone)
	sc.Step(`^the plan shows every task as not done$`, w.thePlanShowsEveryTaskAsNotDone)
	sc.Step(`^the committed plan matches the plan on disk$`, w.theCommittedPlanMatchesThePlanOnDisk)

	// Then: commits and the target
	sc.Step(`^there are no new commits$`, w.thereAreNoNewCommits)
	sc.Step(`^there are no new work commits$`, w.thereAreNoNewWorkCommits)
	sc.Step(`^there is one new work commit$`, w.thereIsOneNewWorkCommit)
	sc.Step(`^there are three new work commits$`, w.thereAreThreeNewWorkCommits)
	sc.Step(`^it contains the work for the (first|second) task$`, w.itContainsTheWorkForTheTask)
	sc.Step(`^its only product file is (\S+)$`, w.itsOnlyProductFileIs)
	sc.Step(`^the work for alpha and beta has been committed$`, w.theWorkForAlphaAndBetaHasBeenCommitted)
	sc.Step(`^the target has no uncommitted changes$`, w.theTargetHasNoUncommittedChanges)
	sc.Step(`^the target uses the containing repository$`, w.theTargetUsesTheContainingRepository)
	sc.Step(`^the target is a Git repository$`, w.theTargetIsAGitRepository)
	sc.Step(`^the target "([^"]*)" is unchanged$`, w.theTargetIsUnchanged)
	sc.Step(`^the targets "([^"]*)" and "([^"]*)" each have their own completed plan and committed work$`, w.theTargetsEachHaveTheirOwnCompletedPlanAndCommittedWork)
	sc.Step(`^the factory's own files and unrelated uncommitted changes are as they were$`, w.theFactorysOwnFilesAndUnrelatedChangesAreAsTheyWere)
}

// ---- Background ----

// The copy needs only the factory's own code. Go dependencies come from the
// shared module cache, so there is nothing to link.
func (w *world) aCopyOfTheFactory() error {
	copy := filepath.Join(w.dir, "factory")
	if err := os.Mkdir(copy, 0o755); err != nil {
		return err
	}
	w.factory = filepath.Join(copy, "factory")
	return run("", "cp", "../factory", "../main.go", "../go.mod", "../go.sum", copy)
}

// The target lives in a test repository with one commit already, so the
// examples can count the commits the factory adds.
func (w *world) aNewTarget() error {
	w.repo = filepath.Join(w.dir, "repo")
	w.target = "target"
	if err := os.MkdirAll(filepath.Join(w.repo, w.target), 0o755); err != nil {
		return err
	}
	if err := run(w.repo, "git", "init", "-q"); err != nil {
		return err
	}
	return run(w.repo, "git", "commit", "-q", "--allow-empty", "-m", "Start")
}

func (w *world) aSeedDescribingTetris() error {
	w.seed = filepath.Join(w.dir, "seed.md")
	return os.WriteFile(w.seed, []byte("Build a game of Tetris that runs in the terminal.\n"), 0o644)
}

// The double plays whichever machine its file is named after: planner,
// doer or validator. It is called the way pi is, `<machine> -p` with the
// prompt on standard input, in the target, and writes each prompt to its
// own file under calls/<machine>/. Then:
//
//   - the planner writes the plan "- [ ] alpha" and "- [ ] beta" if there
//     is none, marks done every task whose work is committed, and answers
//     whether the plan is complete;
//   - the doer writes the work for the first task not done, to a file
//     named after the task, and answers which task it did;
//   - the validator answers whether it is satisfied, and why not.
//
// Files next to it change what it does, as the examples ask:
//
//	prose-plan  the planner keeps the plan in prose, and the doer reads it so
//	writes      the name of the file the doer writes instead
//	says        text the validator says before its result
//	prose       the validator answers in prose, with no result
//	never       the validator is never satisfied
//	once        the validator is not satisfied the first time
const double = `#!/usr/bin/env bash
set -eo pipefail
here="$(dirname "$0")"
role="$(basename "$0")"
mkdir -p "$here/calls/$role"
n=$(ls "$here/calls/$role" | wc -l | tr -d ' ')
cat > "$here/calls/$role/$n"
n=$((n + 1))
plan=.factory/plan.md
case "$role" in
planner)
  if [ -f "$here/prose-plan" ]; then
    if [ ! -f "$plan" ]; then
      mkdir -p .factory
      echo "First alpha, then beta. No checklist here." > "$plan"
    else
      for task in alpha beta; do
        if git cat-file -e "HEAD:./$task" 2>/dev/null && ! grep -q "Did $task." "$plan"; then
          echo "Did $task." >> "$plan"
        fi
      done
    fi
    if grep -q "Did alpha." "$plan" && grep -q "Did beta." "$plan"; then complete=true; else complete=false; fi
  else
    if [ ! -f "$plan" ]; then
      mkdir -p .factory
      printf -- '- [ ] alpha\n- [ ] beta\n' > "$plan"
    else
      for task in $(grep '^- \[ \] ' "$plan" | cut -c7- || true); do
        if git cat-file -e "HEAD:./$task" 2>/dev/null; then
          sed -i.bak "s/^- \[ \] $task$/- [x] $task/" "$plan" && rm "$plan.bak"
        fi
      done
    fi
    if grep -q '^- \[ \] ' "$plan"; then complete=false; else complete=true; fi
  fi
  echo "{\"complete\": $complete}"
  ;;
doer)
  if [ -f "$here/prose-plan" ]; then
    if [ ! -f alpha ]; then task=alpha; else task=beta; fi
  else
    task=$(grep -m1 '^- \[ \] ' "$plan" | cut -c7-)
  fi
  file="$task"
  if [ -f "$here/writes" ]; then file="$(cat "$here/writes")"; fi
  echo "work for $task" > "$file"
  echo "{\"task\": \"$task\"}"
  ;;
validator)
  if [ -f "$here/says" ]; then cat "$here/says"; fi
  satisfied=true
  findings='[]'
  if [ -f "$here/never" ] || { [ -f "$here/once" ] && [ "$n" -eq 1 ]; }; then
    satisfied=false
    findings='["needs a test"]'
  fi
  if [ -f "$here/prose" ]; then
    echo "Looks fine to me, nothing to add."
  else
    echo "{\"satisfied\": $satisfied, \"findings\": $findings}"
  fi
  ;;
esac
`

// A fake pi, first on the PATH, logs its call and answers something
// harmless, so no example can reach the real one.
const fakePi = `#!/usr/bin/env bash
here="$(dirname "$0")"
mkdir -p "$here/calls/pi"
cat > "$here/calls/pi/$(ls "$here/calls/pi" | wc -l | tr -d ' ')"
echo '{"complete": true, "satisfied": true, "findings": []}'
`

func (w *world) machine(role string) string {
	return filepath.Join(w.dir, role)
}

func (w *world) installDouble(role string) error {
	bin := filepath.Join(w.dir, "bin")
	if err := os.MkdirAll(bin, 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(bin, "pi"), []byte(fakePi), 0o755); err != nil {
		return err
	}
	return os.WriteFile(w.machine(role), []byte(double), 0o755)
}

func (w *world) thePlannerPlansAlphaAndBeta() error   { return w.installDouble("planner") }
func (w *world) theDoerDoesTheNextTask() error        { return w.installDouble("doer") }
func (w *world) theValidatorIsAlwaysSatisfied() error { return w.installDouble("validator") }

func (w *world) theFactoryHasStagedAndUnstagedChanges() error {
	tracked := filepath.Join(w.repo, "tracked.txt")
	if err := os.WriteFile(tracked, []byte("committed\n"), 0o644); err != nil {
		return err
	}
	if err := run(w.repo, "git", "add", "tracked.txt"); err != nil {
		return err
	}
	if err := run(w.repo, "git", "commit", "-q", "-m", "Track a file"); err != nil {
		return err
	}
	if err := os.WriteFile(tracked, []byte("changed, not staged\n"), 0o644); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(w.repo, "staged.txt"), []byte("staged\n"), 0o644); err != nil {
		return err
	}
	if err := run(w.repo, "git", "add", "staged.txt"); err != nil {
		return err
	}
	var err error
	w.unrelated, err = w.unrelatedState()
	return err
}

// ---- Given ----

func (w *world) noSeedIsChosen() error    { w.noSeed = true; return nil }
func (w *world) noTargetIsChosen() error  { w.noTarget = true; return nil }
func (w *world) noHarnessIsChosen() error { w.noHarness = true; return nil }

func (w *world) theSeedHasBeenDeleted() error {
	return os.Remove(w.seed)
}

func (w *world) theTargetFolderDoesNotExist() error {
	return os.RemoveAll(w.targetPath())
}

func (w *world) theTargetIsOutsideAnyGitRepository() error {
	w.target = filepath.Join(w.dir, "outside", "target")
	return nil
}

// A new target has no plan. The step just makes sure of it.
func (w *world) noPlan() error {
	return w.thereIsNoPlan()
}

func (w *world) aPlanWithThreeTasksNoneDone() error {
	return w.givenPlan("- [ ] one\n- [ ] two\n- [ ] three\n")
}

func (w *world) aPlanWhoseFirstTaskIsDone() error {
	return w.givenPlan("- [x] one\n- [ ] two\n- [ ] three\n")
}

func (w *world) aPlanInWhichEveryTaskIsDone() error {
	return w.givenPlan("- [x] one\n- [x] two\n- [x] three\n")
}

// A plan the example gives is committed, as an earlier run would have left it.
func (w *world) givenPlan(text string) error {
	if err := os.MkdirAll(filepath.Dir(w.plan()), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(w.plan(), []byte(text), 0o644); err != nil {
		return err
	}
	if err := run(w.repo, "git", "add", "--", w.plan()); err != nil {
		return err
	}
	return run(w.repo, "git", "commit", "-q", "-m", "Plan", "--", w.plan())
}

func (w *world) theDoerCannotBeRun() error {
	return os.Chmod(w.machine("doer"), 0o644)
}

func (w *world) theDoerWritesAFileCalled(name string) error {
	return w.tell("writes", name)
}

func (w *world) theValidatorSaysBeforeItsResult(text string) error {
	return w.tell("says", text+"\n")
}

func (w *world) theValidatorAnswersInProse() error {
	return w.tell("prose", "")
}

func (w *world) theValidatorIsNeverSatisfied() error {
	return w.tell("never", "")
}

func (w *world) theValidatorIsNotSatisfiedTheFirstTime() error {
	return w.tell("once", "")
}

func (w *world) thePlanIsKeptInProse() error {
	return w.tell("prose-plan", "")
}

func (w *world) theValidatorsLensIs(lens string) error {
	w.lens = lens
	return nil
}

func (w *world) theFactoryAllowsAtMostThreeAttempts() error {
	w.attempts = "3"
	return nil
}

// tell sets one of the doubles' switches: a file next to them.
func (w *world) tell(name, value string) error {
	return os.WriteFile(filepath.Join(w.dir, name), []byte(value), 0o644)
}

// ---- When ----

func (w *world) theFactoryRunsOnePass() error {
	return w.runFactory()
}

func (w *world) theFactoryRunsToCompletion() error {
	return w.runFactory("--all")
}

func (w *world) theFactoryBuildsTheTargetToCompletion(target string) error {
	w.target = target
	if err := w.runFactory("--all"); err != nil {
		return err
	}
	if w.exit != 0 {
		return fmt.Errorf("exit %d, output:\n%s", w.exit, w.output)
	}
	return nil
}

func (w *world) theFactoryBuildsTheSameTargetUsingItsAbsolutePath() error {
	return w.theFactoryBuildsTheTargetToCompletion(w.targetPath())
}

// Runs the factory from the test repository, the way the student runs it
// from the repository root, and keeps what it printed and how it ended.
func (w *world) runFactory(extra ...string) error {
	head, err := output(w.repo, "git", "rev-parse", "HEAD")
	if err != nil {
		return err
	}
	w.start = strings.TrimSpace(head)

	var args []string
	if !w.noSeed {
		args = append(args, "--seed", w.seed)
	}
	if !w.noTarget {
		args = append(args, "--target", w.target)
	}
	if !w.noHarness {
		for _, role := range []string{"planner", "doer", "validator"} {
			args = append(args, "--"+role, w.machine(role))
		}
	}
	if w.lens != "" {
		args = append(args, "--lens", w.lens)
	}
	if w.attempts != "" {
		args = append(args, "--attempts", w.attempts)
	}
	args = append(args, extra...)
	cmd := exec.Command(w.factory, args...)
	cmd.Dir = w.repo
	cmd.Env = append(os.Environ(), "PATH="+filepath.Join(w.dir, "bin")+":"+os.Getenv("PATH"))
	out, err := cmd.CombinedOutput()
	w.output = string(out)
	w.exit = cmd.ProcessState.ExitCode()
	var exited *exec.ExitError
	if err != nil && !errors.As(err, &exited) {
		return err // it could not even start
	}
	return nil
}

// ---- Then: what the factory reported ----

func (w *world) itReportsThatThereIsNoSeed() error {
	return w.reported("no seed")
}

func (w *world) itReportsThatATargetIsRequired() error {
	return w.reported("target is required")
}

func (w *world) itReportsThatItCouldNotRunTheMachine(role string) error {
	return w.reported("could not run the " + role)
}

func (w *world) itReportsThatItCouldNotReadTheMachinesResult(role string) error {
	return w.reported("could not read the " + role + "'s result")
}

func (w *world) itReportsThatThePassHitItsLimit() error {
	return w.reported("hit its limit")
}

func (w *world) reported(what string) error {
	if w.exit == 0 || !strings.Contains(w.output, what) {
		return fmt.Errorf("exit %d, output:\n%s", w.exit, w.output)
	}
	return nil
}

// The run step waits for the factory, so by now it has stopped; the step
// says so where the example cares that it did not go on.
func (w *world) theFactoryHasStopped() error {
	return nil
}

// ---- Then: the machines ----

// callsDir is where a double keeps the prompts it was given, one file each.
func (w *world) callsDir(role string) string {
	if role == "pi" {
		return filepath.Join(w.dir, "bin", "calls", "pi")
	}
	return filepath.Join(w.dir, "calls", role)
}

func (w *world) calls(role string) int {
	entries, _ := os.ReadDir(w.callsDir(role))
	return len(entries)
}

// lastCall returns the prompt a machine was given most recently.
func (w *world) lastCall(role string) (string, error) {
	n := w.calls(role)
	if n == 0 {
		return "", fmt.Errorf("the %s was not called; the factory said:\n%s", role, w.output)
	}
	text, err := os.ReadFile(filepath.Join(w.callsDir(role), strconv.Itoa(n-1)))
	return string(text), err
}

func (w *world) piHasBeenCalled() error {
	if w.calls("pi") == 0 {
		return fmt.Errorf("pi was not called; the factory said:\n%s", w.output)
	}
	return nil
}

func (w *world) piHasNotBeenCalled() error {
	if n := w.calls("pi"); n > 0 {
		return fmt.Errorf("pi was called %d times", n)
	}
	return nil
}

func (w *world) theDoersChosenHarnessHasBeenCalled() error {
	if w.calls("doer") == 0 {
		return fmt.Errorf("the doer was not called; the factory said:\n%s", w.output)
	}
	return nil
}

func (w *world) noAgentHasBeenCalled() error {
	n := w.calls("pi")
	for _, role := range []string{"planner", "doer", "validator"} {
		n += w.calls(role)
	}
	if n > 0 {
		return fmt.Errorf("a machine was called %d times", n)
	}
	return nil
}

func (w *world) theDoerHasNotBeenCalled() error {
	if n := w.calls("doer"); n > 0 {
		return fmt.Errorf("the doer was called %d times", n)
	}
	return nil
}

func (w *world) theDoerHasBeenCalled(times string) error {
	want := map[string]int{"once": 1, "twice": 2, "three times": 3}[times]
	if n := w.calls("doer"); n != want {
		return fmt.Errorf("the doer was called %d times; the factory said:\n%s", n, w.output)
	}
	return nil
}

func (w *world) theDoerWasPointedAtThePlanAndAtTheSeed() error {
	prompt, err := w.lastCall("doer")
	if err != nil {
		return err
	}
	for _, path := range []string{w.plan(), w.seed} {
		if !strings.Contains(prompt, path) {
			return fmt.Errorf("the prompt does not name %s:\n%s", path, prompt)
		}
	}
	return nil
}

func (w *world) wasAskedForTheFields(role string, fields ...string) error {
	prompt, err := w.lastCall(role)
	if err != nil {
		return err
	}
	for _, field := range fields {
		if !strings.Contains(prompt, `"`+field+`"`) {
			return fmt.Errorf("the %s's prompt does not ask for %q:\n%s", role, field, prompt)
		}
	}
	return nil
}

func (w *world) thePlannerWasAskedForAResultWithTheField(field string) error {
	return w.wasAskedForTheFields("planner", field)
}

func (w *world) theValidatorWasAskedForAResultWithTheFields(first, second string) error {
	return w.wasAskedForTheFields("validator", first, second)
}

func (w *world) theValidatorWasGiven(text string) error {
	prompt, err := w.lastCall("validator")
	if err != nil {
		return err
	}
	if !strings.Contains(prompt, text) {
		return fmt.Errorf("the validator's prompt does not mention %q:\n%s", text, prompt)
	}
	return nil
}

// The factory names the changed files to the validator, one per line. The
// double writes a task's work to a file named after the task.
func (w *world) validatorWasGivenTheWorkFor(i int) (bool, error) {
	prompt, err := w.lastCall("validator")
	if err != nil {
		return false, err
	}
	tasks, err := w.tasks()
	if err != nil {
		return false, err
	}
	return regexp.MustCompile(`(?m)^- ` + regexp.QuoteMeta(tasks[i].name) + `$`).MatchString(prompt), nil
}

func (w *world) theValidatorWasGivenTheWorkForTheSecondTask() error {
	given, err := w.validatorWasGivenTheWorkFor(1)
	if err != nil {
		return err
	}
	if !given {
		prompt, _ := w.lastCall("validator")
		return fmt.Errorf("the validator was not given the second task's work:\n%s", prompt)
	}
	return nil
}

func (w *world) itWasNotGivenTheWorkForTheFirstTask() error {
	given, err := w.validatorWasGivenTheWorkFor(0)
	if err != nil {
		return err
	}
	if given {
		prompt, _ := w.lastCall("validator")
		return fmt.Errorf("the validator was given the first task's work:\n%s", prompt)
	}
	return nil
}

func (w *world) theDoerWasGivenTheValidatorsFindings() error {
	prompt, err := w.lastCall("doer")
	if err != nil {
		return err
	}
	if !strings.Contains(prompt, "needs a test") {
		return fmt.Errorf("the doer's prompt does not carry the findings:\n%s", prompt)
	}
	return nil
}

// ---- Then: the plan ----

// A task in the plan: one checklist line, "- [ ] name" or "- [x] name".
type task struct {
	name string
	done bool
}

func (w *world) targetPath() string {
	if filepath.IsAbs(w.target) {
		return w.target
	}
	return filepath.Join(w.repo, w.target)
}

func (w *world) plan() string {
	return filepath.Join(w.targetPath(), ".factory", "plan.md")
}

func (w *world) tasks() ([]task, error) {
	text, err := os.ReadFile(w.plan())
	if err != nil {
		return nil, err
	}
	var tasks []task
	for _, line := range strings.Split(string(text), "\n") {
		switch {
		case strings.HasPrefix(line, "- [ ] "):
			tasks = append(tasks, task{name: line[6:]})
		case strings.HasPrefix(line, "- [x] "):
			tasks = append(tasks, task{name: line[6:], done: true})
		}
	}
	return tasks, nil
}

func (w *world) thereIsAPlan() error {
	if _, err := os.Stat(w.plan()); err != nil {
		return fmt.Errorf("there is no plan at %s; the factory said:\n%s", w.plan(), w.output)
	}
	return nil
}

func (w *world) thereIsNoPlan() error {
	if _, err := os.Stat(w.plan()); err == nil {
		return fmt.Errorf("there is a plan at %s", w.plan())
	}
	return nil
}

func (w *world) thereIsNoPlanInTheFactorysFolder() error {
	for _, dir := range []string{filepath.Dir(w.factory), w.repo} {
		if _, err := os.Stat(filepath.Join(dir, ".factory")); err == nil {
			return fmt.Errorf("there is a .factory folder in %s", dir)
		}
	}
	return nil
}

func (w *world) thePlanHasTheTasksAndNoOthers(first, second string) error {
	tasks, err := w.tasks()
	if err != nil {
		return err
	}
	if len(tasks) != 2 || tasks[0].name != first || tasks[1].name != second {
		return fmt.Errorf("the plan has %v", tasks)
	}
	return nil
}

func (w *world) thePlanStillHasThoseThreeTasks() error {
	tasks, err := w.tasks()
	if err != nil {
		return err
	}
	if len(tasks) != 3 || tasks[0].name != "one" || tasks[1].name != "two" || tasks[2].name != "three" {
		return fmt.Errorf("the plan has %v", tasks)
	}
	return nil
}

// done checks the done state of the tasks at the given positions.
func (w *world) done(expected map[int]bool) error {
	tasks, err := w.tasks()
	if err != nil {
		return err
	}
	for i, want := range expected {
		if i >= len(tasks) {
			return fmt.Errorf("the plan has only %d tasks: %v", len(tasks), tasks)
		}
		if tasks[i].done != want {
			return fmt.Errorf("task %d is done=%v in %v; the factory said:\n%s", i+1, tasks[i].done, tasks, w.output)
		}
	}
	return nil
}

func (w *world) thePlanShowsTheFirstTaskAsDone() error {
	return w.done(map[int]bool{0: true})
}

func (w *world) thePlanShowsTheOtherTwoAsNotDone() error {
	return w.done(map[int]bool{1: false, 2: false})
}

func (w *world) thePlanShowsTheFirstTwoTasksAsDone() error {
	return w.done(map[int]bool{0: true, 1: true})
}

func (w *world) thePlanShowsEveryTaskAs(done bool) error {
	tasks, err := w.tasks()
	if err != nil {
		return err
	}
	if len(tasks) == 0 {
		return fmt.Errorf("the plan has no tasks")
	}
	for _, t := range tasks {
		if t.done != done {
			return fmt.Errorf("the plan has %v; the factory said:\n%s", tasks, w.output)
		}
	}
	return nil
}

func (w *world) thePlanShowsEveryTaskAsDone() error    { return w.thePlanShowsEveryTaskAs(true) }
func (w *world) thePlanShowsEveryTaskAsNotDone() error { return w.thePlanShowsEveryTaskAs(false) }

func (w *world) theCommittedPlanMatchesThePlanOnDisk() error {
	committed, err := output(w.targetPath(), "git", "show", "HEAD:./.factory/plan.md")
	if err != nil {
		return err
	}
	onDisk, err := os.ReadFile(w.plan())
	if err != nil {
		return err
	}
	if committed != string(onDisk) {
		return fmt.Errorf("committed:\n%s\non disk:\n%s", committed, onDisk)
	}
	return nil
}

// ---- Then: commits and the target ----

// newCommits lists the commits the last run added, newest first.
func (w *world) newCommits() ([]string, error) {
	out, err := output(w.repo, "git", "rev-list", w.start+"..HEAD")
	if err != nil {
		return nil, err
	}
	return strings.Fields(out), nil
}

// A work commit changes something other than the plan.
func (w *world) workCommits() ([]string, error) {
	commits, err := w.newCommits()
	if err != nil {
		return nil, err
	}
	var work []string
	for _, sha := range commits {
		files, err := w.filesIn(sha)
		if err != nil {
			return nil, err
		}
		if len(files) > 0 {
			work = append(work, sha)
		}
	}
	return work, nil
}

// filesIn lists the files a commit changes, leaving out the plan.
func (w *world) filesIn(sha string) ([]string, error) {
	out, err := output(w.repo, "git", "diff-tree", "--no-commit-id", "--name-only", "-r", sha)
	if err != nil {
		return nil, err
	}
	var files []string
	for _, f := range strings.Split(strings.TrimSpace(out), "\n") {
		if f != "" && !strings.HasSuffix(f, ".factory/plan.md") {
			files = append(files, f)
		}
	}
	return files, nil
}

func (w *world) thereAreNoNewCommits() error {
	commits, err := w.newCommits()
	if err != nil {
		return err
	}
	if len(commits) > 0 {
		return fmt.Errorf("there are %d new commits; the factory said:\n%s", len(commits), w.output)
	}
	return nil
}

func (w *world) thereAreNewWorkCommits(n int) error {
	work, err := w.workCommits()
	if err != nil {
		return err
	}
	if len(work) != n {
		return fmt.Errorf("there are %d new work commits; the factory said:\n%s", len(work), w.output)
	}
	return nil
}

func (w *world) thereAreNoNewWorkCommits() error    { return w.thereAreNewWorkCommits(0) }
func (w *world) thereIsOneNewWorkCommit() error     { return w.thereAreNewWorkCommits(1) }
func (w *world) thereAreThreeNewWorkCommits() error { return w.thereAreNewWorkCommits(3) }

// The double writes a task's work to a file named after the task.
func (w *world) itContainsTheWorkForTheTask(which string) error {
	tasks, err := w.tasks()
	if err != nil {
		return err
	}
	i := map[string]int{"first": 0, "second": 1}[which]
	work, err := w.workCommits()
	if err != nil {
		return err
	}
	files, err := w.filesIn(work[0])
	if err != nil {
		return err
	}
	want := filepath.Join(w.target, tasks[i].name)
	for _, f := range files {
		if f == want {
			return nil
		}
	}
	return fmt.Errorf("the commit has %v, not %s", files, want)
}

func (w *world) itsOnlyProductFileIs(name string) error {
	work, err := w.workCommits()
	if err != nil {
		return err
	}
	files, err := w.filesIn(work[0])
	if err != nil {
		return err
	}
	if len(files) != 1 || files[0] != filepath.Join(w.target, name) {
		return fmt.Errorf("the commit has %v", files)
	}
	return nil
}

func (w *world) theWorkForAlphaAndBetaHasBeenCommitted() error {
	for _, name := range []string{"alpha", "beta"} {
		if err := run(w.targetPath(), "git", "cat-file", "-e", "HEAD:./"+name); err != nil {
			return fmt.Errorf("%s is not committed; the factory said:\n%s", name, w.output)
		}
	}
	return nil
}

func (w *world) theTargetHasNoUncommittedChanges() error {
	status, err := output(w.targetPath(), "git", "status", "--porcelain", "--", ".")
	if err != nil {
		return err
	}
	if strings.TrimSpace(status) != "" {
		return fmt.Errorf("the target has uncommitted changes:\n%s", status)
	}
	return nil
}

func (w *world) theTargetUsesTheContainingRepository() error {
	top, err := output(w.targetPath(), "git", "rev-parse", "--show-toplevel")
	if err != nil {
		return err
	}
	got, _ := filepath.EvalSymlinks(strings.TrimSpace(top))
	want, _ := filepath.EvalSymlinks(w.repo)
	if got != want {
		return fmt.Errorf("the target's repository is %s, not %s", got, want)
	}
	return nil
}

func (w *world) theTargetIsAGitRepository() error {
	if _, err := os.Stat(filepath.Join(w.targetPath(), ".git")); err != nil {
		return fmt.Errorf("%s is not a Git repository; the factory said:\n%s", w.targetPath(), w.output)
	}
	return nil
}

// tree returns what Git has committed for a target: the hash of its tree.
func (w *world) tree(target string) (string, error) {
	out, err := output(w.repo, "git", "rev-parse", "HEAD:"+target)
	return strings.TrimSpace(out), err
}

func (w *world) theTargetIsUnchanged(target string) error {
	now, err := w.tree(target)
	if err != nil {
		return err
	}
	if before, seen := w.trees[target]; seen && before != now {
		return fmt.Errorf("the target %q changed", target)
	}
	w.trees[target] = now
	return nil
}

func (w *world) theTargetsEachHaveTheirOwnCompletedPlanAndCommittedWork(first, second string) error {
	for _, target := range []string{first, second} {
		w.target = target
		if err := w.thePlanShowsEveryTaskAsDone(); err != nil {
			return fmt.Errorf("%s: %w", target, err)
		}
		if err := w.theWorkForAlphaAndBetaHasBeenCommitted(); err != nil {
			return fmt.Errorf("%s: %w", target, err)
		}
		if _, err := w.tree(target); err != nil {
			return err
		}
		w.theTargetIsUnchanged(target) // remember its tree
	}
	return nil
}

// unrelatedState is the factory's own files and the repository's unrelated
// changes, as a string that must not change.
func (w *world) unrelatedState() (string, error) {
	status, err := output(w.repo, "git", "status", "--porcelain", "--", "tracked.txt", "staged.txt")
	if err != nil {
		return "", err
	}
	var files []string
	root := filepath.Dir(w.factory)
	err = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() && d.Name() == ".build" {
			return filepath.SkipDir
		}
		if d.IsDir() {
			return nil
		}
		text, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		files = append(files, fmt.Sprintf("%s %x", path, sha256.Sum256(text)))
		return nil
	})
	sort.Strings(files)
	return status + strings.Join(files, "\n"), err
}

func (w *world) theFactorysOwnFilesAndUnrelatedChangesAreAsTheyWere() error {
	now, err := w.unrelatedState()
	if err != nil {
		return err
	}
	if now != w.unrelated {
		return fmt.Errorf("before:\n%s\nafter:\n%s", w.unrelated, now)
	}
	return nil
}

// ---- helpers ----

// output runs a command in dir and returns what it printed.
func output(dir, name string, args ...string) (string, error) {
	cmd := exec.Command(name, args...)
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("%s %v: %w\n%s", name, args, err, out)
	}
	return string(out), nil
}

// run runs a command in dir, returning its output only when it fails.
func run(dir, name string, args ...string) error {
	_, err := output(dir, name, args...)
	return err
}
