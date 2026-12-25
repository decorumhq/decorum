package main

import (
	"bytes"
	"compress/gzip"
	"io"
	"os"
	"runtime/debug"
	"strings"
	"testing"
)

func stored(t *testing.T, name string) string {
	file, err := os.Open("../../../../conformance/" + name)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	unpacked, err := gzip.NewReader(file)
	if err != nil {
		t.Fatal(err)
	}
	text, err := io.ReadAll(unpacked)
	if err != nil {
		t.Fatal(err)
	}
	return string(text)
}

// Everything has to work with 256 KB of the stack. One of the operations is a step with 2,000 moves.
func TestMain(m *testing.M) {
	debug.SetMaxStack(256 << 10)
	m.Run()
}

func TestOperations(t *testing.T) {
	done, err := replay(strings.NewReader(stored(t, "operations.jsonl.gz")))
	if err != nil {
		t.Fatal(err)
	}
	if done.calls < 5000 || done.reads < 5000 {
		t.Fatalf("only %d calls and %d readings", done.calls, done.reads)
	}
}

func TestTraces(t *testing.T) {
	done, err := replay(strings.NewReader(stored(t, "traces.jsonl.gz")))
	if err != nil {
		t.Fatal(err)
	}
	if done.steps < 1000 {
		t.Fatalf("only %d steps", done.steps)
	}
}

// What the core does with texts, JSON, days, languages and kinds of values.
func TestTexts(t *testing.T) {
	done, err := replay(strings.NewReader(stored(t, "texts.jsonl.gz")))
	if err != nil {
		t.Fatal(err)
	}
	if done.calls < 5000 {
		t.Fatalf("only %d calls", done.calls)
	}
}

// If the replay didn't notice differences, the tests above would be worth nothing.
func TestMistakesAreNoticed(t *testing.T) {
	traces := stored(t, "traces.jsonl.gz")
	operations := stored(t, "operations.jsonl.gz")
	for _, mistake := range []struct{ text, right, wrong, where string }{
		{traces, `"pending":false`, `"pending":true`, "pending"},
		{traces, `"missing":[]`, `"missing":["day"]`, "missing"},
		{traces, `"problems":[]`, `"problems":["a problem"]`, "problems"},
		{traces, `"over":false`, `"over":true`, "state.over"},
		{operations, `"value":true`, `"value":false`, "value"},
		{operations, `is missing"`, `is there"`, "the error"},
	} {
		if !strings.Contains(mistake.text, mistake.right) {
			t.Fatalf("the recording doesn't have %s", mistake.right)
		}
		_, err := replay(strings.NewReader(strings.Replace(mistake.text, mistake.right, mistake.wrong, 1)))
		if err == nil || !strings.Contains(err.Error(), mistake.where) {
			t.Errorf("%s: expected an error about %q, got %.200v", mistake.wrong, mistake.where, err)
		}
	}
}

func BenchmarkTraces(b *testing.B) {
	text, err := os.ReadFile(os.Getenv("TRACES"))
	if err != nil {
		b.Skip("TRACES names the file")
	}
	for b.Loop() {
		if _, err := replay(bytes.NewReader(text)); err != nil {
			b.Fatal(err)
		}
	}
}
