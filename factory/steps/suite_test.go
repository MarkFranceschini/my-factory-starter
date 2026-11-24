package steps

import (
	"flag"
	"os"
	"testing"

	"github.com/cucumber/godog"
	"github.com/cucumber/godog/colors"
)

// Runs spec/features as the factory's test suite. By default it leaves out
// the @real-agent examples. To run those on purpose:
//
//	go test ./steps -godog.tags=@real-agent
var opts = godog.Options{
	Output:   colors.Colored(os.Stdout),
	Format:   "pretty",
	Paths:    []string{"../spec/features"},
	Tags:     "~@real-agent",
	TestingT: nil,
}

func init() {
	godog.BindFlags("godog.", flag.CommandLine, &opts)
}

func TestFeatures(t *testing.T) {
	flag.Parse()
	opts.TestingT = t
	suite := godog.TestSuite{
		Name:                "factory",
		ScenarioInitializer: InitializeScenario,
		Options:             &opts,
	}
	if suite.Run() != 0 {
		t.Fatal("the suite did not pass")
	}
}

// InitializeScenario registers the step definitions. They are the homework.
func InitializeScenario(sc *godog.ScenarioContext) {
}
