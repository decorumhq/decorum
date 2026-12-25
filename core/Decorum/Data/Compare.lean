import Decorum.Data.Json
import Decorum.Text.Lines

/-!
# Comparing a value with the one that an eval expects
-/

namespace Decorum
namespace Json

/-- A value as people would write it, without quotes. Lists have commas between their items. -/
def words : Json → String
  | null => "null"
  | bool value => if value then "true" else "false"
  | num text => text
  | str text => text
  | list items => ",".intercalate (items.map fun item => if item matches null then "" else item.words)
  | obj _ => "[object Object]"

/-- Tells Lean where the pairs in `fits` come from, so that it sees that the values get smaller. -/
@[wf_preprocess] theorem all_zip (items there : List Json) (f : Json × Json → Bool) :
    ((wfParam items).zip there).all f = (items.zip there).attach.unattach.all f := by simp [wfParam]

theorem pair_smaller {items there : List Json} {pair : Json × Json} (h : pair ∈ items.zip there) : sizeOf pair.1 < 1 + sizeOf items := by
  have := List.sizeOf_lt_of_mem (List.of_mem_zip h).1
  omega

macro_rules | `(tactic| decreasing_trivial) => `(tactic| (apply pair_smaller; assumption))

/-- Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
number is equal to its text. `none` is a field that's missing. -/
def fits (expected : Json) (actual : Option Json) : Bool :=
  match expected with
  | list items =>
    match actual with
    | some (list there) => items.length == there.length && (items.zip there).all fun pair => pair.1.fits (some pair.2)
    | _ => false
  | obj fields =>
    match actual with
    | some (obj there) => fields.all fun field => field.2.fits ((obj there).get field.1)
    | some (list _) => fields.isEmpty
    | _ => false
  | leaf => Text.loose leaf.words == Text.loose ((actual.map fun json => json.words).getD "undefined")

end Json
end Decorum
