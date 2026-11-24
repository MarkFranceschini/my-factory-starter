package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	seed := flag.String("seed", "", "seed file")
	target := flag.String("target", "", "target folder")
	flag.Parse()
	_ = seed
	_ = target
	fmt.Println("factory is not built yet")
	os.Exit(1)
}
