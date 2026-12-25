// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Languages, and texts in several of them

package core

import (
	_ "embed"
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`.
type Phrase interface {
	isPhrase()
}

type PhraseSame struct {
	Text string
}

type PhraseEach struct {
	Texts []prelude.Pair[string, string]
}

func (PhraseSame) isPhrase() {}
func (PhraseEach) isPhrase() {}

// The text for a language. If there is none, it's the first text.
func PhraseTextIn(p Phrase, language string) string {
	switch it := p.(type) {
	case PhraseSame:
		text := it.Text
		return text
	case PhraseEach:
		texts := it.Texts
		return prelude.MapOption(
			prelude.Find(texts, func(t prelude.Pair[string, string]) bool {
				return t.First ==
					language
			}).OrElse(prelude.First(texts)),
			func(t prelude.Pair[string, string]) string { return t.Second },
		).Or("")
	default:
		panic(prelude.Unreachable)
	}
}

// Reads a text or an object with texts. Returns `none` for anything else, and if there is no text.
func PhraseOfJSON(json JSON) prelude.Option[Phrase] {
	switch it := json.(type) {
	case JSONStr:
		text := it.Text
		return prelude.Some[Phrase](PhraseSame{Text: text})
	case JSONObj:
		fields := it.Fields
		texts := prelude.FilterMap(fields, func(x prelude.Pair[string, JSON]) prelude.Option[prelude.Pair[string, string]] {
			language := x.First
			text := x.Second
			return prelude.MapOption(JSONAsText(text), func(text2 string) prelude.Pair[string, string] {
				return prelude.Pair[string, string]{First: language, Second: text2}
			})
		})
		if len(texts) == 0 || int64(len(texts)) != int64(len(fields)) {
			return prelude.Option[Phrase]{}
		}
		return prelude.Some[Phrase](PhraseEach{Texts: texts})
	default:
		return prelude.Option[Phrase]{}
	}
}

// The phrase as it's written in an agent.
func PhraseJSON(p Phrase) JSON {
	switch it := p.(type) {
	case PhraseSame:
		text := it.Text
		return JSONStr{Text: text}
	case PhraseEach:
		texts := it.Texts
		return JSONObj{
			Fields: prelude.Map(texts, func(x prelude.Pair[string, string]) prelude.Pair[string, JSON] {
				language := x.First
				text := x.Second
				return prelude.Pair[string, JSON]{First: language, Second: JSONStr{Text: text}}
			}),
		}
	default:
		panic(prelude.Unreachable)
	}
}

// The English names of scripts and regions.
//
//go:embed tables/locale_place_table.txt
var LocalePlaceTable string

// The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty.
func localeNames(tag string) prelude.Pair[string, string] {
	value := prelude.MapOption(
		lineFor(LocaleNameTable, tag, "="),
		func(line string) []string { return prelude.Split(line, "=") },
	)
	if value.OK && !(len(value.Value) == 0) && !(len(value.Value[1:]) == 0) && len(value.Value[1:][1:]) == 0 {
		english := value.Value[0]
		own := value.Value[1:][0]
		return prelude.Pair[string, string]{First: english, Second: own}
	}
	return prelude.Pair[string, string]{First: "", Second: ""}
}

// The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`.
func localePlaced(tag string) string {
	parts := prelude.Split(tag, "-")
	places := prelude.Map(
		prelude.Drop(parts, 1),
		func(place_ string) string { return lineFor(LocalePlaceTable, place_, "=").Or(place_) },
	)
	var value string
	if len(places) == 0 {
		value = ""
	} else {
		value = " (" + strings.Join(places, ", ") + ")"
	}
	return localeNames(prelude.First(parts).Or("")).First + value
}

// The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
// tag.
func LanguageName(language string) string {
	value := LocaleUsual(language)
	if !value.OK {
		return language
	}
	tag := value.Value
	own := localeNames(tag).First
	if own == "" {
		return localePlaced(tag)
	}
	return own
}

// What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `Loosely`, it's the names without the region, such
// as "Spanish" for `es-MX`.
func namesOf(language string, loosely bool) []string {
	tag := localeTagOf(language).Or(language)
	var all []string
	if loosely {
		all = prelude.FlatMap(localeAbove(tag), func(t string) []string {
			return []string{localeNames(t).First, localeNames(t).Second}
		})
	} else {
		all = slices.Concat(
			[]string{
				LanguageName(language),
				localeNames(tag).Second,
				localeNames(language).Second,
			},
			prelude.Map(
				prelude.Filter(
					slices.Concat([]string{language}, localeAbove(tag)),
					func(t string) bool { return prelude.Has(t, "-") },
				),
				localePlaced,
			),
		)
	}
	return prelude.Map(
		prelude.Filter(all, func(name string) bool { return !(name == "") }),
		func(name string) string { return TextLower(name) },
	)
}

// Finds the entry of `Languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
// Returns `none` if there is none.
func Among(languages []string, written string) prelude.Option[string] {
	wanted := strings.Join(prelude.Split(TextLower(TextStrip(written)), "_"), "-")
	if wanted == "" {
		return prelude.Option[string]{}
	}
	base := func(tag string) string {
		return prelude.First(prelude.Split(TextLower(tag), "-")).Or("")
	}
	isTag := localeOnlyLetters(base(wanted), 2) || localeOnlyLetters(base(wanted), 3)
	bare := strings.Join(prelude.Split(strings.Join(prelude.Split(wanted, "（"), "("), " ("), "(")
	isName := func(name string) bool {
		return wanted == name ||
			prelude.TakeText(prelude.Length(name)+1, bare) == strings.Join(prelude.Split(name, " ("), "(")+"("
	}
	value := prelude.Option[string]{}
	if isTag {
		value = prelude.Find(languages, func(l string) bool { return base(l) == base(wanted) })
	}
	return prelude.Find(languages, func(l string) bool {
		return TextLower(l) ==
			wanted
	}).OrElse(value).OrElse(prelude.Find(languages, func(l string) bool { return slices.Contains(namesOf(l, false), wanted) }).OrElse(prelude.Find(languages, func(l string) bool { return slices.ContainsFunc(namesOf(l, true), isName) })))
}
