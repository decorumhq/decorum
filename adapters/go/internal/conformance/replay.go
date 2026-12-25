// Command conformance replays what Lean has recorded, and stops at the first difference.
// conformance/README.steps.md describes the lines.
//
//	lake exe traces 7 400 80 | go run ./internal/conformance
package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/decorumhq/decorum/adapters/go/internal/conformance/cases"
	"github.com/decorumhq/decorum/adapters/go/internal/core"
	"github.com/decorumhq/decorum/adapters/go/internal/place"
)

type tally struct{ steps, calls, reads int }

func main() {
	done, err := replay(os.Stdin)
	if err == nil && done == (tally{}) {
		err = errors.New("the input is empty")
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Printf("%d steps, %d calls and %d readings, all the same\n", done.steps, done.calls, done.reads)
}

// conversation is what the next step starts from.
type conversation struct {
	agent core.Agent
	state core.State
}

func replay(from io.Reader) (done tally, err error) {
	lines := bufio.NewReader(from)
	var now conversation
	for number := 1; ; number++ {
		line, end := lines.ReadBytes('\n')
		if len(line) > 1 {
			if err := now.check(line, &done); err != nil {
				return done, fmt.Errorf("line %d: %w", number, err)
			}
		}
		if end == io.EOF {
			return done, nil
		}
		if end != nil {
			return done, end
		}
	}
}

func (now *conversation) check(line []byte, done *tally) error {
	entry, err := place.Parse(line)
	if err != nil {
		return err
	}
	kind, _ := entry.Field("kind")
	switch kind.Text() {
	case "call":
		name, _ := entry.Field("name")
		call := cases.Calls[name.Text()]
		if call == nil {
			return fmt.Errorf("there is no function %s", name)
		}
		args, _ := entry.Field("args")
		done.calls++
		return about(line, same(entry, "value", func() ([]byte, error) { return convert(args, name.Text(), call) }))
	case "read":
		done.reads++
		return about(line, reading(entry))
	case "broken":
		done.reads++
		text, _ := entry.Field("json")
		if _, err := place.Parse([]byte(text.Text())); err != nil {
			return nil
		}
		return about(line, errors.New("this isn't JSON, but it was read"))
	case "agent", "resume":
		if now.agent, err = part(entry, "agent", core.DecodeAgent); err != nil {
			return err
		}
		if kind.Text() == "resume" {
			return nil
		}
		now.state = core.NewState()
		return about(line, same(entry, "problems", written(core.AgentAllProblems(now.agent), place.WriteList(place.WriteText))))
	case "step":
		event, err := part(entry, "event", core.DecodeEvent)
		if err != nil {
			return err
		}
		time, err := part(entry, "now", place.Nat)
		if err != nil {
			return err
		}
		now.state = core.Step(now.agent, time, event, now.state)
		done.steps++
		texts := place.WriteList(place.WriteText)
		return about(line, errors.Join(
			same(entry, "state", written(now.state, core.EncodeState)),
			same(entry, "missing", written(core.Missing(now.agent, now.state), texts)),
			same(entry, "pending", written(core.Pending(now.agent, now.state), place.WriteFlag)),
			// Reading a state and writing it again changes nothing.
			same(entry, "state", func() ([]byte, error) {
				state, _ := entry.Field("state")
				return convert(state, "state", place.Again(core.DecodeState, core.EncodeState))
			})))
	}
	return fmt.Errorf("the kind %s is unknown", kind)
}

func about(line []byte, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%w\nin %.3000s", err, line)
}

func part[T any](entry place.Value, name string, read func(place.Place) T) (T, error) {
	value, ok := entry.Field(name)
	if !ok {
		var none T
		return none, fmt.Errorf("the field %q is missing", name)
	}
	return place.Read(value, name, read)
}

func written[T any](value T, write func(*place.Writer, T)) func() ([]byte, error) {
	return func() ([]byte, error) { return place.Write(value, write), nil }
}

// convert reads a value, does something with it, and writes the result.
func convert(value place.Value, name string, do func(place.Place, *place.Writer)) ([]byte, error) {
	to := &place.Writer{}
	_, err := place.Read(value, name, func(at place.Place) struct{} { do(at, to); return struct{}{} })
	return to.Bytes(), err
}

// same compares a field of the line with what Go gives.
func same(entry place.Value, name string, ours func() ([]byte, error)) error {
	lean, ok := entry.Field(name)
	if !ok {
		return fmt.Errorf("the field %q is missing", name)
	}
	text, err := ours()
	if err != nil {
		return err
	}
	value, err := place.Parse(text)
	if err != nil {
		return fmt.Errorf("%w in %s", err, text)
	}
	if at, lean, ours, differ := place.Difference(lean, value, name); differ {
		return fmt.Errorf("%s\n    Lean: %s\n    Go:   %s", at, lean, ours)
	}
	return nil
}

func reading(entry place.Value) error {
	name, _ := entry.Field("type")
	again := cases.Types[name.Text()]
	if again == nil {
		return fmt.Errorf("there is no type %s", name)
	}
	text, _ := entry.Field("json")
	value, err := place.Parse([]byte(text.Text()))
	if err != nil {
		return err
	}
	out, err := convert(value, name.Text(), again)
	expected, fails := entry.Field("error")
	if fails != (err != nil) || fails && err.Error() != expected.Text() {
		return fmt.Errorf("the error\n    Lean: %s\n    Go:   %v", expected, err)
	}
	if fails {
		return nil
	}
	return same(entry, "value", func() ([]byte, error) { return out, nil })
}
