// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # Comparing a value with the one that an eval expects

package core

import (
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A value as people would write it, without quotes. Lists have commas between their items.
func jsonWords(json JSON) string {
	switch it := json.(type) {
	case JSONNull:
		return "null"
	case JSONBool:
		value := it.Value
		if value {
			return "true"
		}
		return "false"
	case JSONNum:
		text := it.Text
		return text
	case JSONStr:
		text := it.Text
		return text
	case JSONList:
		items := it.Items
		return strings.Join(
			prelude.Map(items, func(item JSON) string {
				if prelude.Is[JSONNull](item) {
					return ""
				}
				return jsonWords(item)
			}),
			",",
		)
	case JSONObj:
		return "[object Object]"
	default:
		panic(prelude.Unreachable)
	}
}

// Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
// number is equal to its text. `none` is a field that's missing.
func JSONFits(expected JSON, actual prelude.Option[JSON]) bool {
	switch it := expected.(type) {
	case JSONList:
		items := it.Items
		if actual.OK && prelude.Is[JSONList](actual.Value) {
			there := actual.Value.(JSONList).Items
			return int64(len(items)) == int64(len(there)) &&
				prelude.All(prelude.Zip(items, there), func(pair prelude.Pair[JSON, JSON]) bool {
					return JSONFits(pair.First, prelude.Some[JSON](pair.Second))
				})
		}
		return false
	case JSONObj:
		fields := it.Fields
		if actual.OK && prelude.Is[JSONObj](actual.Value) {
			there := actual.Value.(JSONObj).Fields
			return prelude.All(fields, func(field prelude.Pair[string, JSON]) bool {
				return JSONFits(field.Second, JSONGet(JSONObj{Fields: there}, field.First))
			})
		}
		if actual.OK && prelude.Is[JSONList](actual.Value) {
			return len(fields) == 0
		}
		return false
	default:
		return textLoose(jsonWords(expected)) ==
			textLoose(prelude.MapOption(actual, func(json JSON) string { return jsonWords(json) }).Or("undefined"))
	}
}
