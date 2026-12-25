import Render.Dialect
import Render.Passes

/-!
# Lists and conditions, for languages with comprehensions

Python and Elixir can both write `for x in xs if x.y` for a `map` with a `filter` in it. This is what their printers have in common.
-/

namespace Render

def introduces (e : Ex) (v : String) : Bool := e.all.any (·.introduced.contains v)

/-- What comes after `for x in`, and the conditions. -/
structure Source where
  item : String
  list : Ex
  tests : List Ex := []
deriving Inhabited

/-- A filter in the list becomes a condition. -/
partial def sourceOf (x : String) (l : Ex) : Source := match l with
  | .op .listFilter [inner, .lam [(y, _)] test _] =>
    if x != y && (introduces test x || test.count x > 0) then { item := x, list := l }
    else let s := sourceOf x inner; { s with tests := s.tests ++ [put y (.var x) test] }
  | l => { item := x, list := l }

/-- Whether a list is best written as a comprehension. -/
def Ex.isMade : Ex → Bool
  | .op .listMap [_, .lam ..] | .op .listFilter [_, .lam ..] | .op .listFlatMap [_, .lam ..] => true
  | .op .listFilterMap [_, .lam _ (.ite _ (.some _) (.none _) _) _] | .op .listFilterMap [_, .lam _ (.ite _ (.none _) (.some _) _) _] => true
  | _ => false

/-- `if c then a else b` as `and` and `or`, if one of the two is a truth value. -/
def choice (c a b : Ex) (r : Ty) : Ex :=
  match a, b with
  | .lit (.bool true), .lit (.bool false) => c
  | .lit (.bool false), .lit (.bool true) => .op .not [c]
  | a, .lit (.bool false) => if a.isStatement then .ite c a b r else .op .and [c, a]
  | .lit (.bool true), b => if b.isStatement then .ite c a b r else .op .or [c, b]
  | a, b => .ite c a b r

end Render
