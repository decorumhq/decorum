import Render.Language
import Render.Lists

/-!
# Elixir

Each structure is a struct in a module of its own. The functions of a Lean file, and its other types, are in one module with the name of
the file. If there's a structure with that name, like `Agent`, they share the module.

An enumeration is an atom. A constructor with one field is `{:is, "x"}`, and with more of them `{:run, %{id: 1, fact: "x"}}`, so that no
code depends on their order. `none` is `nil`.

A `match` stays one: as clauses of a function, or as a `case`. `mix format` does the layout. It takes away the parentheses that nobody
needs, but it never breaks a text or a line that ends with `do`.
-/

namespace Render.Elixir
open Lean (Name Format format)
open Std.Format

/-! ## Names -/

/-- Words of the language. No variable can have these names. -/
def keywords : List String := ["after", "and", "catch", "do", "else", "end", "false", "fn", "in", "nil", "not", "or", "rescue", "true", "when"]

/-- What `Kernel` has already, so a function that's called without its module can't have these names. -/
def kernel : List String := keywords ++
  ["abs", "alias", "apply", "binding", "case", "ceil", "cond", "dbg", "def", "destructure", "div", "elem", "exit", "floor", "for", "hd", "if",
   "import", "inspect", "length", "match?", "max", "min", "node", "put_elem", "quote", "raise", "receive", "rem", "require", "reraise", "round",
   "self", "send", "spawn", "struct", "super", "tap", "then", "throw", "tl", "to_charlist", "to_string", "trunc", "try", "unless", "unquote",
   "use", "with"]

/-- The types that Elixir has already. -/
def types : List String :=
  ["any", "arity", "as_boolean", "atom", "binary", "bitstring", "boolean", "byte", "char", "charlist", "float", "fun", "function", "identifier",
   "integer", "iodata", "iolist", "keyword", "list", "map", "mfa", "module", "node", "none", "number", "pid", "port", "reference", "string",
   "struct", "term", "timeout", "tuple"]

/-- The modules of the core, and those of the tests. -/
def root (f : File) : String := if f.isCore then "DecorumAI.Core" else "DecorumAI.Conformance"

/-- `Agent` for `Decorum.Agent`. -/
def moduleOf (f : File) : String := ".".intercalate (f.path.map fun s => pascal [s])

/-- The name of a function without its module. What the module says already is left out: `Agent.find` is `find` in the module `Agent`, and
`agent_spoken` in another one. A question ends with `?`. -/
def localName (p : Program) (f : File) (d : Decl) : String :=
  let common := (p.parts d.name).zip (f.path.map fun s => pascal [s])
  let own := (p.parts d.name).drop (common.takeWhile fun (a, b) => a == b).length
  let own := if own.isEmpty then (p.parts d.name).getLast?.toList else own
  match d with
  | .func _ _ _ .bool _ => avoid kernel <|
    let words := (snake own).splitOn "_"
    "_".intercalate (words.filter fun w => w != "is" || words.length == 1) ++ "?"
  | .const .. | .func .. => avoid kernel (snake own)
  | _ => avoid types (snake own)

/-- A struct is a module, and everything else is in the module of its file. -/
def special (p : Program) (n : Name) : Option String := do
  let f ← p.files.find? (·.decls.any (·.name == n))
  let d ← f.decls.find? (·.name == n)
  return if d matches .record .. then pascal (p.parts n) else s!"{moduleOf f}.{localName p f d}"

/-- The atom of a constructor. Elixir reads `:nil`, `:true` and `:false` as something else. -/
def atom (c : String) : String := ":" ++ avoid ["nil", "true", "false"] (snake [c])

def names : Names where
  type := pascal
  value := fun _ => snake
  field := fun f => snake [f]
  -- `&1` is an argument of a short function.
  var := fun v => if v.startsWith "&" then v else snake [v]
  ctor := fun _ => atom
  none_ := "nil"
  reserved := keywords
  special

/-- The file that is being printed. -/
def here : P (Option File) := do
  let env ← read
  return env.program.files.find? (·.decls.any (·.name == env.definition))

/-- A name without its module, if it's the own one. -/
def near (name : String) : P String := do
  let some f ← here | return name
  let own := moduleOf f ++ "."
  return if name.startsWith own && !((name.drop own.length).toString.contains '.') then (name.drop own.length).toString else name

/-! ## Layout -/

def nested (body : List Format) : Format := nest 2 (hard ++ lines body)

/-- Everything on one line, if it has no line breaks of its own. -/
def flat (f : Format) : String := f.pretty 1000000

def args (es : List Code) : Format := "(" ++ joinSep (es.map (·.at 4)) ", " ++ ")"
def callOf (f : String) (es : List Code) : Code := { text := text f ++ args es }
def infix_ (p : Nat) (sym : String) (a b : Code) : Code := { text := f!"{a.at p} {sym} {b.at (p + 1)}", prec := p }
/-- `++` and `<>` start from the right. -/
def infixRight (p : Nat) (sym : String) (a b : Code) : Code := { text := f!"{a.at (p + 1)} {sym} {b.at p}", prec := p }

/-- A piece of a text, as it's written between two characters. Only the second one has to be escaped. -/
def escaped (close : Char) (s : String) : String := go s.toList
where
  go : List Char → String
    | '#' :: '{' :: rest => "\\#{" ++ go rest
    | c :: rest => one c ++ go rest
    | [] => ""
  one (c : Char) : String :=
    if c == close then String.ofList ['\\', c] else if c == '"' then "\"" else if (escape c).length == 1 && isHidden c then "\\u{" ++ hex c.toNat ++ "}"
    else escape c

/-- A text of pieces and of code between `#{` and `}`. With several quotes in it, it reads better as `~s(…)`. -/
def joinPieces (parts : List (String ⊕ String)) : String :=
  let all := (parts.filterMap fun | .inl s => some s.toList | _ => none).flatten
  let (open_, close) := if all.count '"' < 2 then ("\"", '"') else if !all.any fun c => c == '(' || c == ')' then ("~s(", ')') else ("~s|", '|')
  open_ ++ String.join (parts.map fun | .inl s => escaped close s | .inr code => "#{" ++ code ++ "}") ++ close.toString

def quote (s : String) : String := joinPieces [.inl s]

/-! ## Types -/

partial def ty (t : Ty) : P String := do
  match t with
  | .bool => return "boolean()"
  | .nat => return "non_neg_integer()"
  | .int => return "integer()"
  | .str => return "String.t()"
  | .unit => return "nil"
  | .list a => return s!"[{← ty a}]"
  | .opt a => return s!"{← ty a} | nil"
  | .pair a b => return s!"\{{← ty a}, {← ty b}}"
  | .fn args r => return s!"({", ".intercalate (← args.mapM ty)} -> {← ty r})"
  | .named n =>
    let name ← near (← typeName n)
    return if (← declOf n) matches some (.record ..) then s!"{name}.t()" else s!"{name}()"

/-! ## Patterns -/

/-- The parts of a pattern, and what a guard has to say. -/
structure Made where
  text : Format
  guards : List String := []

/-- Whether an arm above takes every value where the column `i` is `gone`, whatever is in the others. -/
def isGone (above : List (List Pat)) (i : Nat) (gone : Pat) : Bool :=
  above.any fun ps => ps[i]? == some gone && ps.zipIdx.all fun (p, j) => j == i || p matches .any | .var _

/-- `nil` and `zero` say that an arm above has these. `hint` is what a value is called that only a guard needs. -/
partial def pattern (nil_ zero : Bool) (hint : String) (p : Pat) : P Made := do
  let inside := pattern false false hint
  let whole (ps : List Made) (text : List Format → Format) : Made := { text := text (ps.map (·.text)), guards := ps.flatMap (·.guards) }
  match p with
  | .any => return { text := "_" }
  | .var n => return { text := ← varName n }
  | .lit (.nat n) => return { text := toString n }
  | .lit (.str s) => return { text := quote s }
  | .lit (.bool b) => return { text := toString b }
  | .none => return { text := "nil" }
  | .nil => return { text := "[]" }
  | .some p => match p with
    | .var _ | .any =>
      if nil_ then return ← inside p
      let name ← if let .var n := p then varName n else pure hint
      return { text := name, guards := [s!"not is_nil({name})"] }
    | p => inside p
  | .succ p => match p with
    | .var _ | .any =>
      if zero then return ← inside p
      let name ← if let .var n := p then varName n else pure hint
      return { text := name, guards := [s!"{name} > 0"] }
    | _ => fail "a pattern for a number above 1"
  | .cons .. =>
    let (items, rest) := spread p
    let items ← items.mapM inside
    let made := whole items (joinSep · ", ")
    match rest with
    | .nil => return { made with text := f!"[{made.text}]" }
    | rest => do
      let rest ← inside rest
      return { text := f!"[{made.text} | {rest.text}]", guards := made.guards ++ rest.guards }
  | .pair a b => return whole [← inside a, ← inside b] fun ps => "{" ++ joinSep ps ", " ++ "}"
  | .record n fs =>
    let name ← typeName n
    let fs := fs.filter fun (_, p) => !(p matches .any)
    let ps ← fs.mapM (inside ·.2)
    return whole ps fun ps => f!"%{name}" ++ "{" ++ joinSep ((fs.zip ps).map fun ((f, _), p) => f!"{names.field f}: {p}") ", " ++ "}"
  | .ctor n c fs =>
    let all ← ctorFields n c
    let ps ← fs.mapM (inside ·.2)
    return match all with
    | [] => { text := atom c }
    | [_] => whole ps fun ps => "{" ++ f!"{atom c}, {ps.headD "_"}" ++ "}"
    | _ =>
      let used := (fs.zip ps).filter fun ((_, p), _) => !(p matches .any)
      if used.isEmpty then { text := "{" ++ f!"{atom c}, _" ++ "}" } else
      whole ps fun _ => "{" ++ f!"{atom c}, " ++ "%{" ++ joinSep (used.map fun ((f, _), p) => f!"{names.field f}: {p.text}") ", " ++ "}}"
where
  spread : Pat → List Pat × Pat
    | .cons a b => let (items, rest) := spread b; (a :: items, rest)
    | p => ([], p)

/-- In Lean, `n + 1` gives the number before. In Elixir, the variable is the number itself. -/
partial def before (p : Pat) (e : Ex) : Ex := match p with
  | .succ (.var n) => put n (.op .natPred [.var n]) e
  | .some p => before p e
  | .cons a b | .pair a b => before b (before a e)
  | .ctor _ _ fs | .record _ fs => fs.foldl (fun e (_, p) => before p e) e
  | _ => e

/-! ## Expressions -/

/-- What an `if` can't tell from `nil`. -/
def isBool (t : Ty) : P Bool := return (← behind t) matches .bool

/-- The item of an option or a list. -/
def itemOf (e : Ex) : P Ty := do
  match ← behind (← typeOf e) with
  | .opt a | .list a => return a
  | _ => fail "the item of something that has none"

/-- An `if` without parentheses. Where it needs some, `at` puts them there. -/
def ifCode (c yes : Format) (no : Option Format) : Code :=
  { text := f!"if {c}, do: {yes}" ++ (match no with | some no => f!", else: {no}" | none => nil), prec := 3 }

def isNil (a : Code) : Code := callOf "is_nil" [a]
def notNil (a : Code) : Code := infix_ 7 "!=" a "nil"

/-- Short enough for one line together with what's around it. -/
def fits (fs : List Format) (long : Nat := 88) : Bool := !fs.any (·.isTall) && (fs.map (·.width)).sum ≤ long

/-- The constructor, if the arm is for one without fields, and for nothing else. -/
def sameAs : List Pat × Ex → Option (Name × String)
  | ([.ctor n c []], _) => some (n, c)
  | _ => none

def guarded (head : Format) (guards : List String) : Format :=
  if guards.isEmpty then head else f!"{head} when {" and ".intercalate guards}"

section
variable (print : Ex → P Code)

/-- What comes after `if`. An option counts as true if it has a value. -/
def condition (e : Ex) : P Format := do
  match e with
  | .op .optIsSome [a] =>
    let c ← if ← isBool (← itemOf a) then print e else print a
    return c.at 4
  | e => return (← print e).at 4

/-- `if x = a, do: b, else: other` for an option, and `b` with `x` in it. The option itself is used if it's only a place. -/
def opened (a : Ex) (x : String) (t : Ty) (b : Ex) : P (Format × Code) := do
  if a.isPath then return ((← print a).at 4, ← print (put x a b))
  let name ← varName x
  let b' ← withVars [(x, t)] (print b)
  let a' := (← print a).at 4
  return (if b.count x == 0 then a' else f!"{name} = {a'}", b')

/-- All conditions of `if … else if …`, and the last value. -/
partial def branches : Ex → List (Ex × Ex) × Ex
  | .ite c a b _ =>
    -- The shorter way to say it, with the usual case first.
    let (c, a, b) := match c with
      | .op .not [c] => (c, b, a)
      | .op .optIsNone [c] => (.op .optIsSome [c], b, a)
      | c => (c, a, b)
    if a matches .ite .. && !(b matches .ite ..) then
      -- Without a chain in the first branch, there's less to read at once.
      let (rest, last) := branches a
      ((.op .not [c], b) :: rest, last)
    else
      let (rest, last) := branches b
      ((c, a) :: rest, last)
  | e => ([], e)

mutual

/-- An expression where statements can be. -/
partial def block (e : Ex) : P (List Format) := do
  match e with
  -- `case find(a, name) do` doesn't need a name for the value.
  | .bind n t v (.cases [(.var m, t')] arms r) _ =>
    if n == m && !v.isStatement && arms.all (·.2.count n == 0) then return [← case [(v, t)] arms]
    return f!"{← varName n} = {lines (← block v)}" :: (← withVars [(n, t)] (block (.cases [(.var m, t')] arms r)))
  | .bind n t v b _ => return f!"{← varName n} = {lines (← block v)}" :: (← withVars [(n, t)] (block b))
  | .cases ss arms _ => return [← case ss arms]
  | .ite .. =>
    match branches e with
    | ([(c, a)], b) =>
      let head ← condition print c
      let yes ← block a
      let no ← if b matches .none _ then pure [] else block b
      if yes.length ≤ 1 && no.length ≤ 1 && fits (head :: yes ++ no) 74 && !(a matches .ite ..) && !(b matches .ite ..) then
        return [(ifCode head (lines yes) no.head?).text]
      return [f!"if {head} do" ++ nested yes ++ (if no.isEmpty then nil else hard ++ "else" ++ nested no) ++ hard ++ "end"]
    | (all, last) =>
      let arms ← all.mapM fun (c, a) => return arrow (← print c).text (← block a)
      return ["cond do" ++ nested (arms ++ [arrow "true" (← block last)]) ++ hard ++ "end"]
  | .op .optGetD [.op .optMap [a, .lam [(x, t)] b _], other] =>
    let (head, yes) ← opened print a x t b
    let no := (← print other).text
    if fits [head, yes.text, no] 74 then return [(ifCode head (yes.at 4) (some no)).text]
    return [f!"if {head} do" ++ nested [yes.text] ++ hard ++ "else" ++ nested [no] ++ hard ++ "end"]
  | .op .optMap [a, .lam [(x, t)] b _] | .op .optBind [a, .lam [(x, t)] b _] =>
    let (head, yes) ← opened print a x t b
    if fits [head, yes.text] 78 then return [(ifCode head (yes.at 4) none).text]
    return [f!"if {head} do" ++ nested [yes.text] ++ hard ++ "end"]
  | e => return [(← print e).text]

partial def arrow (head : Format) (body : List Format) : Format :=
  if body.length == 1 && fits (head :: body) then f!"{head} -> {lines body}" else f!"{head} ->" ++ nested body

partial def case (ss : List (Ex × Ty)) (arms : List (List Pat × Ex)) : P Format := do
  let on ← ss.mapM fun (s, _) => print s
  let on : Format := match on with
    | [one] => one.text
    | many => "{" ++ joinSep (many.map (·.at 4)) ", " ++ "}"
  -- `nil` comes first, so what's after it needs no guard.
  let arms : List (List Pat × Ex) := match arms with
    | [([.some p], a), ([.none], b)] | [([.some p], a), ([.any], b)] => if p matches .var _ | .any then [([.none], b), ([.some p], a)] else arms
    | arms => arms
  let groups := arms.splitBy fun a b => (sameAs a).isSome && (sameAs b).isSome && a.2 == b.2
  let single ← clauses (ss.map (·.2)) (ss.map fun _ => none) (groups.filterMap (·.head?))
  let arms := (groups.zip single).map fun (same, ps, guards, body) =>
    match same.filterMap sameAs with
    | (n, c) :: rest =>
      if rest.isEmpty then (ps, guards, body) else
      -- Several constructors without fields, and the same for each of them.
      let name := ((snake [n.getString!]).splitOn "_").getLastD "kind"
      let name := if same.any (·.2.count name > 0) then name ++ "_" else name
      ([text name], [s!"{name} in [{", ".intercalate ((c :: rest.map (·.2)).map atom)}]"], body)
    | [] => (ps, guards, body)
  let arms := arms.map fun (ps, guards, body) =>
    let head := match ps with
      | [one] => one
      | many => "{" ++ joinSep many ", " ++ "}"
    arrow (guarded head guards) body
  return f!"case {on} do" ++ nested arms ++ hard ++ "end"

/-- The patterns, guards and statements of each arm. `params` are the variables that the columns have as parameters of a function. -/
partial def clauses (types : List Ty) (params : List (Option String)) (arms : List (List Pat × Ex)) :
    P (List (List Format × List String × List Format)) := do
  arms.zipIdx.mapM fun ((ps, body), k) => do
    let above := (arms.take k).map (·.1)
    let vars ← ((types.zip ps).flatMapM fun (t, p) => patVars p t)
    let mut result := ps.foldl (fun e p => before p e) body
    let mut heads := []
    let mut guards := []
    let mut scope := vars
    for (p, i) in ps.zipIdx do
      let param := params.getD i none
      let hint ← match param with
        | some x => varName x
        | none => pure (["value", "value2", "value3"].find? (result.count · == 0) |>.getD "value4")
      let mut made ← pattern (isGone above i .none) (isGone above i (.lit (.nat 0))) hint p
      if let some x := param then
        if result.count x > 0 then
          match p with
          | .any => made := { made with text := hint }
          -- The same value under two names.
          | .some (.var v) => result := put x (.var v) result
          | .some .any => made := { made with text := hint }
          | _ => made := { made with text := f!"{made.text} = {hint}" }
          scope := (x, types.getD i .unit) :: scope
        else if p matches .any then made := { made with text := "_" ++ hint }
      heads := heads ++ [made.text]
      guards := guards ++ made.guards
    return (heads, guards, ← withVars scope (block result))

/-- `fn x -> … end` or `& &1.x`. -/
partial def function (ps : List (String × Ty)) (b : Ex) : P Code := do
  match ps, b with
  | [(x, t)], b =>
    -- One `&` can't be inside of another.
    let nestedOnes ← b.all.anyM fun e => match e with
      | .lam .. | .op .strAppend _ => return true
      | .ref n => return !(← isConst n)
      | _ => return false
    let one := put x (.var "&1") b
    if b.count x == 1 && !b.isStatement && !(b matches .ite .. | .var _ | .some _) && !nestedOnes then
      let c ← withVars [("&1", t)] (print one)
      if fits [c.text] 50 then
        if b.isPath then return f!"& {c.text}"
        if b matches .call .. then return f!"&{c.text}"
        return f!"&({c.text})"
  | _, _ => pure ()
  -- A `match` on the parameters gives several clauses.
  if let .cases ss arms _ := b then
    if ss.length == ps.length && (ss.zip ps).all fun ((s, _), (x, _)) => s == .var x then
      let arms ← clauses (ps.map (·.2)) (ps.map (some ·.1)) arms
      return (text "fn" ++ nested (arms.map fun (heads, guards, body) => arrow (guarded (joinSep heads ", ") guards) body) ++ hard ++ "end" : Format)
  let body ← withVars ps (block b)
  let head ← ps.mapM fun (x, _) => do
    let name ← varName x
    return text (if b.count x == 0 then "_" else name)
  let gap := if body.length == 1 && fits (head ++ body) then text " " else hard
  return (text "fn " ++ arrow (joinSep head ", ") body ++ gap ++ "end" : Format)

/-- `x <- xs`, conditions, and the value, for a comprehension. -/
partial def made (e : Ex) : P (List Format × List Format) := do
  let over (x : String) (t : Ty) (l : Ex) (tests : List Ex) (value : P (List Format × List Format)) : P (List Format × List Format) := do
    let s := sourceOf x l
    let from_ := f!"{← varName x} <- {(← print s.list).at 4}"
    withVars [(x, t)] do
      let tests ← (s.tests ++ tests).mapM (condition print)
      let (more, value) ← value
      return (from_ :: tests ++ more, value)
  let last (b : Ex) : P (List Format × List Format) := return ([], ← block b)
  match e with
  | .op .listMap [l, .lam [(x, t)] b _] => over x t l [] (last b)
  | .op .listFilter [l, .lam [(x, t)] test _] => over x t l [test] (last (.var x))
  | .op .listFilterMap [l, .lam [(x, t)] (.ite c (.some v) (.none _) _) _] => over x t l [c] (last v)
  | .op .listFilterMap [l, .lam [(x, t)] (.ite c (.none _) (.some v) _) _] => over x t l [.op .not [c]] (last v)
  | .op .listFlatMap [l, .lam [(x, t)] b _] => over x t l [] (made b)
  | _ => fail "a comprehension of something else"

end

/-- Whether a `for` can be all of it. -/
partial def canBeFor : Ex → Bool
  | .op .listFlatMap [_, .lam _ b _] => canBeFor b
  | e => e.isMade

/-- Whether a `for` says it better than functions of `Enum`. -/
def isFor (e : Ex) : Bool := canBeFor e && match e with
  | .op .listFlatMap _ => true
  | .op .listFilterMap _ => true
  | .op .listMap [l, .lam [(x, _)] ..] => !(sourceOf x l).tests.isEmpty
  | _ => false

/-- A function as an argument. -/
def argument (f : Ex) : P Code := do
  match f with
  | .lam ps b _ => function print ps b
  | f => print f

/-- A function of `Enum` or `List`: the list, the name, and the other arguments. `none` if it's written in another way. -/
def stage (e : Ex) : P (Option (Ex × String × List Code)) := do
  if isFor e then return none
  let one (f : String) (l g : Ex) : P (Option (Ex × String × List Code)) := return some (l, f, [← argument print g])
  match e with
  | .op .listMap [l, f] => one "Enum.map" l f
  | .op .listFilter [l, .lam ps (.op .not [b]) r] => one "Enum.reject" l (.lam ps b r)
  | .op .listFilter [l, f] => one "Enum.filter" l f
  | .op .listFlatMap [l, f] => one "Enum.flat_map" l f
  | .op .listAny [l, f] => one "Enum.any?" l f
  | .op .listAll [l, f] => one "Enum.all?" l f
  | .op .listFind [l, f] => one "Enum.find" l f
  | .op .listFindSome [l, f] =>
    -- `find_value` goes on after `false`.
    if ← isBool (← itemOf e) then fail "a search for a truth value"
    one "Enum.find_value" l f
  | .op .listTakeWhile [l, f] => one "Enum.take_while" l f
  | .op .listFoldl [l, f, z] =>
    -- The parameters come the other way round here.
    let f ← match f with
      | .lam [a, b] body r => argument print (.lam [b, a] body r)
      | .ref n => match ← declOf n with
        | some (.func _ _ [a, b] r _) => argument print (.lam [b, a] (.call n [.var a.1, .var b.1]) r)
        | _ => fail "a fold with something else than a function"
      | f => do let f ← print f; pure (f!"fn item, all -> {f.at 20}.(all, item) end" : Code)
    return some (l, "Enum.reduce", [← print z, f])
  | .op .listReverse [l] => return some (l, "Enum.reverse", [])
  | .op .listHead [l] => return some (l, "List.first", [])
  | .op .listLast [l] => return some (l, "List.last", [])
  | .op .listTake [l, n] => return some (l, "Enum.take", [← print n])
  | .op .listDrop [l, n] => return some (l, "Enum.drop", [← print n])
  | .op .strJoin [l, s] =>
    let mark ← if s == .lit (.str "") then pure [] else pure [← print s]
    match l with
    | .op .listMap [l, f] => if isFor (.op .listMap [l, f]) then return some (.op .listMap [l, f], "Enum.join", mark) else
      return some (l, "Enum.map_join", (if mark.isEmpty then [(quote "" : Code)] else mark) ++ [← argument print f])
    | l => return some (l, "Enum.join", mark)
  | _ => return none

/-- `xs |> Enum.filter(f) |> Enum.map(g)` -/
partial def piped (e : Ex) : P Code := do
  match ← stage print e with
  | some (l, f, rest) => return { text := f!"{(← piped l).at 9} |> {(callOf f rest).text}", prec := 9 }
  | none => print e

def own (e : Ex) : P (Option Code) := do
  match e with
  | .call f es => return some (callOf (← near (← valueName f)) (← es.mapM fun e => argument print e))
  | .ref n =>
    let name ← near (← valueName n)
    match ← declOf n with
    | some (.func _ _ ps ..) => return some (s!"&{name}/{ps.length}" : Code)
    | _ => return some (s!"{name}()" : Code)
  | .lam ps b _ => some <$> function print ps b
  | .cases .. | .bind .. => return some ((lines (← block print e) : Format) : Code)
  | .ite .. =>
    let (all, last) := branches e
    let no ← if last matches .none _ then pure none else some <$> print last
    let code ← all.foldrM (init := no) fun (c, a) no => return some (ifCode (← condition print c) ((← print a).at 4) (no.map (·.at 4)))
    return code
  | .op .optGetD [.op .optMap [a, .lam [(x, t)] b _], other] =>
    let (head, yes) ← opened print a x t b
    let whole (sym : String) (p : Nat) (nil_ : String) : Code :=
      { text := f!"{if a.isPath || b.count x == 0 then head else f!"({head})"} {nil_} nil {sym} {yes.at (p + 1)}", prec := p }
    match other with
    | .lit (.bool false) => return some (whole "and" 5 "!=")
    | .lit (.bool true) => return some (whole "or" 4 "==")
    | other => return some (ifCode head (yes.at 4) (some ((← print other).at 4)))
  | .op .optMap [a, .lam [(x, t)] b _] | .op .optBind [a, .lam [(x, t)] b _] =>
    let (head, yes) ← opened print a x t b
    return some (ifCode head (yes.at 4) none)
  | .op .optMap [a, .ref f] | .op .optBind [a, .ref f] =>
    if !a.isPath || (← isBool (← itemOf a)) then return none
    return some (ifCode ((← print a).at 4) ((← print (.call f [a])).at 4) none)
  | .op .optGetD [a, b] | .op .optOr [a, b] =>
    if ← isBool (← itemOf a) then return none
    return some (infix_ 4 "||" (← print a) (← print b))
  | .op .optToList [a] =>
    if (← behind (← itemOf a)) matches .list _ then return some (callOf "Prelude.to_list" [← print a])
    return some (callOf "List.wrap" [← print a])
  | .op .listFilterMap [l, f] =>
    if !isFor e then
      return some { text := f!"{(← piped (.op .listMap [l, f])).text} |> Enum.reject(&is_nil/1)", prec := 9 }
    comprehension
  | .op .not [.op (.listContains _) [l, a]] => return some (infix_ 10 "not in" (← print a) (← print l))
  | .op .not [.op .strIsEmpty [a]] => return some (infix_ 7 "!=" (← print a) "\"\"")
  | .op .not [.op .listIsEmpty [a]] => return some (infix_ 7 "!=" (← print a) "[]")
  -- `x == :a`, `x in [:a, :b]` or `match?({:is, _}, x)`
  | .isCtor x t c =>
    if (← ctorFields t c).isEmpty then return some (infix_ 7 "==" (← print x) (atom c))
    return some (callOf "match?" [s!"\{{atom c}, _}", ← print x])
  | .op .or _ =>
    let parts := spine .or e
    let some ctors := parts.mapM (fun | .isCtor x t c => some (x, t, c) | _ => none) | return none
    let some (x, _, _) := ctors.head? | return none
    if ctors.any (·.1 != x) || !(← ctors.allM fun (_, t, c) => return (← ctorFields t c).isEmpty) then return none
    return some (infix_ 10 "in" (← print x) (s!"[{", ".intercalate (ctors.map fun (_, _, c) => atom c)}]" : String))
  | e =>
    if isFor e then return ← comprehension
    match ← stage print e with
    | none => return none
    | some (l, f, rest) =>
      if (← stage print l).isSome then return some (← piped e)
      return some (callOf f ((← print l) :: rest))
where
  piped := Elixir.piped print
  comprehension : P (Option Code) := do
    let (parts, value) ← made print e
    let head := joinSep parts ", "
    if value.length == 1 && fits (parts ++ value) then return some (f!"for({head}, do: {lines value})" : Format)
    return some ((f!"for {head} do" ++ nested value ++ hard ++ "end" : Format) : Code)

end

/-- Texts and values as one text with `#{…}`. What's too long for that is added with `<>`. -/
def joinedText (es : List Ex) (cs : List Code) : P Code := do
  let mut all : List Code := []
  let mut open_ : List (String ⊕ String) := []
  for (e, c) in es.zip cs do
    if let .lit (.str s) := e then
      if (open_.map (·.elim String.length String.length)).sum + s.length > 90 && !open_.isEmpty then
        all := all ++ [close open_]
        open_ := []
      open_ := open_ ++ [.inl s]
    else if !c.text.isTall && c.text.width ≤ 60 && !(flat c.text).toList.any fun ch => ch == '"' || ch == '\\' then
      open_ := open_ ++ [.inr (flat c.text)]
    else
      let number := (← behind (← typeOf e)) matches .nat | .int
      all := all ++ (if open_.isEmpty then [] else [close open_]) ++ [if number then callOf "Integer.to_string" [c] else c]
      open_ := []
  match (all ++ (if open_.isEmpty then [] else [close open_])).reverse with
  | [] => return quote ""
  | last :: rest => return rest.foldl (fun all c => infixRight 11 "<>" c all) last
where
  close (parts : List (String ⊕ String)) : Code := joinPieces parts

def op (o : Op) (es : List Ex) (cs : List Code) : P Code := do
  let known (e : Option Ex) : Bool := match e with
    | some (.lit (.str s)) => s != ""
    | some (.lit (.nat n)) => n != 0
    | _ => false
  match o, cs with
  | .not, [a] => return { text := f!"not {a.at 15}", prec := 15 }
  | .and, [a, b] => return infix_ 5 "and" a b
  | .or, [a, b] => return infix_ 4 "or" a b
  | .eq _, [a, b] => return infix_ 7 "==" a b
  | .ne _, [a, b] => return infix_ 7 "!=" a b
  | .lt, [a, b] => return infix_ 8 "<" a b
  | .le, [a, b] => return infix_ 8 "<=" a b
  | .add, [a, b] => return infix_ 12 "+" a b
  | .intSub, [a, b] => return infix_ 12 "-" a b
  | .natPred, [a] => return infix_ 12 "-" a "1"
  | .mul, [a, b] => return infix_ 13 "*" a b
  | .intNeg, [a] => return { text := f!"-{a.at 15}", prec := 15 }
  | .natToInt, [a] => return a
  | .sub, [a, b] => return callOf "max" [infix_ 12 "-" a b, "0"]
  | .min, _ => return callOf "min" cs
  | .max, _ => return callOf "max" cs
  | .div, _ => return callOf (if known es[1]? then "div" else "Prelude.quotient") cs
  | .mod, _ => return callOf (if known es[1]? then "rem" else "Prelude.remainder") cs
  | .strAppend, _ => joinedText es cs
  | .strIsEmpty, [a] => return infix_ 7 "==" a "\"\""
  | .listIsEmpty, [a] => return infix_ 7 "==" a "[]"
  | .strSplit, _ => return callOf (if known es[1]? then "String.split" else "Prelude.split") cs
  | .strContains, _ => return callOf (if known es[1]? then "String.contains?" else "Prelude.has?") cs
  | .strLower, [a] => return callOf "String.downcase" [a, ":ascii"]
  | .strTrim, _ => return callOf "Prelude.trim" cs
  | .strChars, _ => return callOf "String.codepoints" cs
  | .strCode, _ => return callOf "Prelude.code" cs
  | .strOfCode, _ => return callOf "Prelude.of_code" cs
  | .strLength, _ => return callOf "Prelude.size" cs
  | .strTake, _ => return callOf "Prelude.take" cs
  | .strDrop, _ => return callOf "Prelude.drop" cs
  | .strPieces, _ => return callOf "Prelude.pieces" cs
  | .strTokens, _ => return callOf "Prelude.tokens" cs
  | .strQuote, _ => return callOf "Prelude.quoted" cs
  | .strByte, _ => return callOf "Prelude.byte" cs
  | .strSorted, _ => return callOf "Enum.sort" cs
  | .strOfNat, _ | .strOfInt, _ => return callOf "Integer.to_string" cs
  | .listLength, _ => return callOf "length" cs
  | .listContains _, [l, a] => return infix_ 10 "in" a l
  | .listZip, _ => return callOf "Enum.zip" cs
  | .listFirst, _ => return callOf "hd" cs
  | .listRest, _ => return callOf "tl" cs
  | .optIsSome, [a] => return notNil a
  | .optIsNone, [a] => return isNil a
  | .optGet, [a] => return a
  | .optGetD, _ | .optOr, _ => return callOf "Prelude.or_else" cs
  | .optMap, _ | .optBind, _ => return callOf "Prelude.map_some" cs
  | .optToList, _ => return callOf "Prelude.to_list" cs
  | .fst, [a] => return callOf "elem" [a, "0"]
  | .snd, [a] => return callOf "elem" [a, "1"]
  | o, _ => fail s!"the operation {o.name}"

def keyword (f : Field) (c : Code) : Format := f!"{names.field f.name}: {c.at 4}"

def dialect : Dialect where
  ty := ty
  own := own
  call := callOf
  quote := quote
  textTakesNumbers := true
  unit := "nil"
  none_ := fun _ => return "nil"
  some_ := fun _ a => return a
  list := fun _ es => return ("[" ++ joinSep (es.map (·.at 4)) ", " ++ "]" : Format)
  append := fun _ parts => return joinParts parts
  pair := fun _ _ a b => return ("{" ++ f!"{a.at 4}, {b.at 4}" ++ "}" : Format)
  defaults := true
  record := fun n fs => return (f!"%{← typeName n}" ++ "{" ++ joinSep (fs.map fun (f, c) => keyword f c) ", " ++ "}" : Format)
  update := fun _ b fs => return ("%{" ++ f!"{b.at 4} | " ++ joinSep (fs.map fun (f, c) => keyword f c) ", " ++ "}" : Format)
  ctor := fun _ c fs => return match fs with
    | [] => atom c
    | [(_, a)] => ("{" ++ f!"{atom c}, {a.at 4}" ++ "}" : Format)
    | fs => ("{" ++ f!"{atom c}, " ++ "%{" ++ joinSep (fs.map fun (f, c) => keyword f c) ", " ++ "}}" : Format)
  enumerator := fun _ c => return atom c
  field := fun a f => return f!"{a.at 20}.{names.field f}"
  isCtor := fun _ _ _ => fail "a test for a constructor"
  part := fun _ _ _ _ => fail "a field of a constructor outside of a pattern"
  lam := fun _ _ _ _ => fail "a function"
  apply := fun f es => return f!"{f.at 20}.{args es}"
  op := op
  let_ := fun _ _ _ _ => fail "a statement"
  declare := fun _ _ => fail "a statement"
  switch := fun _ _ _ _ _ => fail "a statement"
  unreachable := "raise \"unreachable\""
  match_ := some fun _ _ => fail "a match"
  bind := some fun _ _ _ _ => fail "a let"
where
  /-- `[a, b | rest]`, and `++` between the others. -/
  joinParts : List Part → Code
    | [] => "[]"
    | [.items es] => ("[" ++ joinSep (es.map (·.at 4)) ", " ++ "]" : Format)
    | [.all l _] => l
    | [.items es, .all l _] => ("[" ++ joinSep (es.map (·.at 4)) ", " ++ f!" | {l.at 4}]" : Format)
    | .items es :: rest => infixRight 11 "++" ("[" ++ joinSep (es.map (·.at 4)) ", " ++ "]" : Format) (joinParts rest)
    | .all l _ :: rest => infixRight 11 "++" l (joinParts rest)

/-! ## Passes -/

/-- Truth values without a `match`, and options with one where `if x = a` can't be used: if the value needs statements of its own, or if
it's a truth value, because `if` can't tell `false` from `nil`. -/
partial def prepare (e : Ex) : P Ex := do
  match ← e.mapM prepare with
  | .ite c a b .bool => return choice c a b .bool
  | .cases [(s, t)] as .bool =>
    let same := Ex.cases [(s, t)] as .bool
    let test (ps : List Pat) : Ex := match ps.flatMap (tests s) with
      | [] => .lit (.bool true)
      | a :: rest => rest.foldl (fun a b => .op .and [a, b]) a
    let yes := (as.takeWhile fun (ps, b) => b == .lit (.bool true) && ps.all fun p => isFlat p).map (·.1)
    if !s.isPath && yes.length > 1 then return same
    if let [([.any], .lit (.bool false))] := as.drop yes.length then
      return match yes.map test with
        | [] => .lit (.bool false)
        | a :: rest => rest.foldl (fun a b => .op .or [a, b]) a
    return same
  | .op .optGetD [.op .optMap [a, .lam [(x, t)] b r], other] =>
    if ← plain t b then return .op .optGetD [.op .optMap [a, .lam [(x, t)] b r], other]
    return .cases [(a, .opt t)] [([.none], other), ([.some (.var x)], b)] r
  | .op .optMap [a, .lam [(x, t)] b r] =>
    if ← plain t b then return .op .optMap [a, .lam [(x, t)] b r]
    return .cases [(a, .opt t)] [([.none], .none r), ([.some (.var x)], .some b)] (.opt r)
  | .op .optBind [a, .lam [(x, t)] b r] =>
    if ← plain t b then return .op .optBind [a, .lam [(x, t)] b r]
    let .opt item ← behind r | fail "a bind without an option"
    return .cases [(a, .opt t)] [([.none], .none item), ([.some (.var x)], b)] r
  | e => return e
where
  plain (t : Ty) (b : Ex) : P Bool := return !b.isStatement && !(← isBool t)
  isFlat : Pat → Bool
    | .ctor _ _ fs => fs.all fun (_, p) => (p matches .any)
    | .none | .some .any | .nil | .lit _ => true
    | _ => false

/-! ## Declarations -/

def remark (doc : Option String) (what : Format) : P Format := do
  return commented ("# " ++ ·) "" "# " "" (← doc.mapM docText) what

/-- `@doc`, `@moduledoc` or `@typedoc`. -/
def note (name : String) (doc : Option String) (params : List String := []) : P (List Format) := do
  let some doc ← doc.mapM (docText · params) | return []
  let doc := ((doc.replace "\\" "\\\\").replace "#{" "\\#{").replace "\"\"\"" "\\\"\\\"\\\""
  return [lines ((s!"@{name} \"\"\"" :: doc.splitOn "\n" ++ ["\"\"\""]).map text)]

def field (f : Field) : P Format := do remark f.doc f!"{names.field f.name}: {← ty f.type}"

/-- The same in a module that has nothing but its struct, so all other types need the name of their module. -/
def fieldAlone (f : Field) : P Format := do
  let type ← within .anonymous (ty f.type)
  remark f.doc f!"{names.field f.name}: {type}"

/-- Items in brackets, one in each line if there are comments. -/
def listed (open_ close : String) (items : List Format) : Format :=
  if !items.any (·.isTall) then open_ ++ joinSep items ", " ++ close
  else open_ ++ nest 2 (hard ++ joinSep items ("," ++ hard)) ++ hard ++ close

/-- What a struct's module starts with. -/
def fieldsOfStruct (fs : List Field) (alone : Bool) : P (List Format) := do
  let needed := (fs.filter (·.default.isNone)).map fun f => text s!":{names.field f.name}"
  let given ← fs.filterMapM fun f => f.default.mapM fun e => return f!"{names.field f.name}: {(← dialect.ex e).at 4}"
  let keys := if needed.isEmpty then [] else [f!"@enforce_keys [{joinSep needed ", "}]"]
  return keys ++ [f!"defstruct [{joinSep (needed ++ given) ", "}]", "", listed "@type t :: %__MODULE__{" "}" (← fs.mapM (if alone then fieldAlone else field))]

def struct (d : Decl) : P (List Format) := within d.name do
  match d with
  | .record _ doc fs =>
    let doc ← note "moduledoc" doc (fs.map (·.name))
    return (if doc.isEmpty then [text "@moduledoc false"] else doc) ++ [text ""] ++ (← fieldsOfStruct fs true)
  | _ => return []

/-- The types, and then the functions of a file. -/
def decl (exported : Lean.NameSet) (d : Decl) : P (List (List Format)) := within d.name do
  let typed (n : Name) (doc : Option String) (t : Format) : P (List (List Format)) := do
    return [(← note "typedoc" doc) ++ [f!"@type {(← near (← typeName n)).toLower} :: " ++ t]]
  match d with
  | .record .. => return []
  | .alias n doc t => typed n doc (text (← ty t))
  | .enum n doc cs =>
    if cs.any (·.doc.isSome) then
      typed n doc (nest 2 (hard ++ lines (← cs.zipIdx.mapM fun (c, i) => remark c.doc (text ((if i == 0 then "" else "| ") ++ atom c.name)))))
    else typed n doc (text (" | ".intercalate (cs.map fun c => atom c.name)))
  | .union n doc cs =>
    let cases ← cs.zipIdx.mapM fun (c, i) => do
      let shape ← match c.fields with
        | [] => pure (text (atom c.name))
        | [f] => pure ("{" ++ f!"{atom c.name}, {← ty f.type}" ++ "}")
        | fs => pure (listed ("{" ++ atom c.name ++ ", %{") "}}" (← fs.mapM field))
      let about := match c.fields with
        | [f] => [c.doc, f.doc].filterMap id
        | _ => c.doc.toList
      remark (if about.isEmpty then none else some (" ".intercalate about)) ((if i == 0 then "" else "| ") ++ shape)
    typed n doc (nest 2 (hard ++ lines cases))
  | .const n doc t e =>
    let doc ← if exported.contains n then note "doc" doc else pure []
    let name ← near (← valueName n)
    if d.table?.isSome then
      -- It's read when the module is compiled.
      let up := (((← read).program.files.find? fun f => f.decls.any (·.name == n)).map (·.path.length - 1)).getD 0
      let path := quote (String.join (List.replicate up "../") ++ (← tablePath n))
      return [[f!"@{name}_file Path.join(__DIR__, {path})", f!"@external_resource @{name}_file", f!"@{name} File.read!(@{name}_file)"],
        doc ++ [f!"@spec {name}() :: {← ty t}", define exported n f!"{name}()" [text s!"@{name}"]]]
    let value ← block dialect.ex e
    let value := if e.isWork then [f!"Prelude.once(\{__MODULE__, :{name}}, fn ->" ++ nested value ++ hard ++ "end)"] else value
    return [doc ++ [f!"@spec {name}() :: {← ty t}", define exported n f!"{name}()" value]]
  | .func n doc ps r e => withVars ps do
    let name ← near (← valueName n)
    let spec := f!"@spec {name}({joinSep (← ps.mapM fun (_, t) => return text (← ty t)) ", "}) :: {← ty r}"
    let defs ← match e with
      | .cases ss arms _ =>
        if ss.all (fun (s, _) => ps.any fun (p, _) => s == .var p) && (ss.map (·.1)).eraseDups.length == ss.length then
          -- One clause for each arm, with a pattern for every parameter.
          let columns (row : List Pat) : List Pat := ps.map fun (p, _) =>
            (((ss.zip row).find? fun ((s, _), _) => s == .var p).map (·.2)).getD .any
          let arms := nilFirst (arms.map fun (row, b) => (columns row, b))
          let arms ← clauses dialect.ex (ps.map (·.2)) (ps.map (some ·.1)) arms
          pure (arms.map fun (heads, guards, body) => define exported n (guarded f!"{name}({joinSep heads ", "})" guards) body)
        else pure [define exported n (← head name ps e) (← block dialect.ex e)]
      | e => pure [define exported n (← head name ps e) (← block dialect.ex e)]
    let doc ← if exported.contains n then note "doc" doc (ps.map (·.1)) else
      match doc with
      | none => pure []
      | some doc => pure ((← docText doc (ps.map (·.1))).splitOn "\n" |>.map fun l => text ("# " ++ l))
    return [doc ++ [spec] ++ defs]
where
  head (name : String) (ps : List (String × Ty)) (e : Ex) : P Format := do
    let ps ← ps.mapM fun (x, _) => return text ((if e.count x == 0 then "_" else "") ++ (← varName x))
    return f!"{name}({joinSep ps ", "})"
  /-- A pattern for `nil` in front of the one for a value, so that one needs no guard. -/
  nilFirst (arms : List (List Pat × Ex)) : List (List Pat × Ex) := match arms with
    | [(a, x), (b, y)] =>
      let only := (a.zip b).all fun
        | (.some (.var _), .none) | (.some .any, .none) | (.some (.var _), .any) | (.any, .any) => true
        | _ => false
      if !only then arms else [((a.zip b).map fun | (.some _, _) => .none | (p, _) => p, y), (a, x)]
    | arms => arms
  define (exported : Lean.NameSet) (n : Name) (head : Format) (body : List Format) : Format :=
    let def_ := if exported.contains n then "def" else "defp"
    if body.length == 1 && fits (head :: body) 84 then f!"{def_} {head}, do: {lines body}"
    else f!"{def_} {head} do" ++ nested body ++ hard ++ "end"

/-! ## JSON -/

/-- The function that reads a type. -/
partial def reader (local_ : Bool) (t : Ty) : P String := do
  match ← behind t with
  | .bool => return "&Place.flag/1"
  | .nat => return "&Place.natural/1"
  | .int => return "&Place.integer/1"
  | .str => return "&Place.text/1"
  | .list a => return s!"Place.items({← reader local_ a})"
  | .opt a => return s!"Place.option({← reader local_ a})"
  | .pair a b => return s!"Place.pair({← reader local_ a}, {← reader local_ b})"
  | .named n => return s!"&{← codec n local_}read_{← wireName n}/1"
  | .unit | .fn .. => fail "a type that JSON doesn't have"
where
  codec (n : Name) (local_ : Bool) : P String := do
    let core := (← coreFiles).any (·.decls.any (·.name == n))
    return if core && !local_ then "Wire." else ""
  wireName (n : Name) : P String := return snake (← parts n)

/-- The value as plain data for JSON. -/
partial def writer (local_ : Bool) (t : Ty) (v : String) (deep : Nat := 0) : P String := do
  let x := if deep == 0 then "x" else s!"x{deep + 1}"
  match ← behind t with
  | .list a =>
    let item ← writer local_ a x (deep + 1)
    if item == x then return v
    if item.endsWith s!"({x})" && !((item.dropEnd (x.length + 2)).toString.contains '(') then return s!"Enum.map({v}, &{(item.dropEnd (x.length + 2)).toString}/1)"
    return s!"Enum.map({v}, fn {x} -> {item} end)"
  | .opt a =>
    let some_ ← writer local_ a x (deep + 1)
    return if some_ == x then v else s!"Place.maybe({v}, fn {x} -> {some_} end)"
  | .pair a b => return s!"(fn \{{x}, {x}_} -> [{← writer local_ a x (deep + 1)}, {← writer local_ b s!"{x}_" (deep + 1)}] end).({v})"
  | .named n => return s!"{← reader.codec n local_}write_{← reader.wireName n}({v})"
  | _ => return v

/-- The type that is JSON itself. -/
def json (n : Name) : P (List (List Format)) := do
  let (_, number) ← jsonShape
  let name ← reader.wireName n
  let t ← typeName n
  let read := s!"read_{name}"
  let write := s!"write_{name}"
  let a (c : String) := atom c
  return [
    [text s!"@spec {read}(Place.t()) :: {t}()",
     text s!"def {read}(%Place\{value: value} = at) do" ++ nested ["case value do" ++ nested [
      text s!"nil -> {a "null"}",
      text s!"value when is_boolean(value) -> \{{a "bool"}, value}",
      text s!"value when is_number(value) -> \{{a "num"}, {← valueName number}(Place.digits(value))}",
      text s!"value when is_binary(value) -> \{{a "str"}, value}",
      text s!"value when is_list(value) -> \{{a "list"}, Place.items(&{read}/1).(at)}",
      text s!"_ -> \{{a "obj"}, Place.entries(at, &{read}/1)}"] ++ hard ++ "end"] ++ hard ++ "end"],
    [text s!"@spec {write}({t}()) :: term()",
     text s!"def {write}({a "null"}), do: nil",
     text s!"def {write}(\{{a "bool"}, value}), do: value",
     text s!"def {write}(\{{a "num"}, value}), do: Place.number(value)",
     text s!"def {write}(\{{a "str"}, value}), do: value",
     text s!"def {write}(\{{a "list"}, items}), do: Enum.map(items, &{write}/1)",
     text s!"def {write}(\{{a "obj"}, fields}), do: Map.new(fields, fn \{name, item} -> \{name, {write}(item)} end)"]]

/-- `local_` says that the functions for the types of the core are in this module, too. -/
def codec (d : Decl) (local_ : Bool := true) : P (List (List Format)) := do
  if d matches .alias .. then return []
  let name ← reader.wireName d.name
  let t := (← typeName d.name) ++ (if d matches .record .. then ".t()" else "()")
  let read (f : Field) : P Format := do
    -- The struct has the default itself.
    let other := if f.default.isSome then ", :optional" else ""
    return f!"{names.field f.name}: " ++ "{" ++ f!"{quote f.name}, {← reader local_ f.type}{other}" ++ "}"
  let write (from_ : String) (f : Field) : P Format := return f!"{quote f.name} => {← writer local_ f.type (from_ ++ names.field f.name)}"
  let specs (body out : List Format) : List (List Format) :=
    [text s!"@spec read_{name}(Place.t()) :: {t}" :: body, text s!"@spec write_{name}({t}) :: term()" :: out]
  match d with
  | .record n _ fs =>
    return specs
      [f!"def read_{name}(at) do" ++ nested [f!"Place.struct(at, {← typeName n}, [{joinSep (← fs.mapM read) ", "}])"] ++ hard ++ "end"]
      [f!"def write_{name}(value) do" ++ nested ["%{" ++ joinSep (← fs.mapM (write "value.")) ", " ++ "}"] ++ hard ++ "end"]
  | .enum _ _ cs =>
    return specs
      [f!"def read_{name}(at), do: Place.one_of(at, [{joinSep (cs.map fun c => f!"\{{quote c.name}, {atom c.name}}") ", "}])"]
      (cs.map fun c => f!"def write_{name}({atom c.name}), do: {quote c.name}")
  | .union n _ cs =>
    if ← isJson n then return ← json n
    if cs.any (·.fields.any (·.default.isSome)) then fail "a constructor with a default, which has no struct to take it from"
    let arms ← cs.mapM fun c => do
      let fields := f!"Place.fields(at, [{joinSep (← c.fields.mapM read) ", "}], [\"kind\"])"
      let value : List Format := match c.fields with
        | [] => ["[] = Place.fields(at, [], [\"kind\"])", atom c.name]
        | [f] => [f!"[{names.field f.name}: value] = {fields}", "{" ++ f!"{atom c.name}, value" ++ "}"]
        | _ => ["{" ++ f!"{atom c.name}, Map.new({fields})" ++ "}"]
      return f!"{quote c.name} ->" ++ nested value
    let out ← cs.mapM fun c => do
      let kind := f!"\"kind\" => {quote c.name}"
      match c.fields with
      | [] => return f!"def write_{name}({atom c.name}), do: %" ++ "{" ++ kind ++ "}"
      | [f] => return f!"def write_{name}(" ++ "{" ++ f!"{atom c.name}, value" ++ "}) do" ++
          nested ["%{" ++ f!"{kind}, {quote f.name} => {← writer local_ f.type "value"}" ++ "}"] ++ hard ++ "end"
      | fs => return f!"def write_{name}(" ++ "{" ++ f!"{atom c.name}, value" ++ "}) do" ++
          nested ["%{" ++ joinSep (kind :: (← fs.mapM (write "value."))) ", " ++ "}"] ++ hard ++ "end"
    return specs
      [f!"def read_{name}(at) do" ++ nested [f!"case Place.kind(at, [{joinSep (cs.map fun c => text (quote c.name)) ", "}]) do" ++ nested arms ++ hard ++ "end"] ++ hard ++ "end"]
      out
  | _ => return []

/-! ## Files -/

inductive Mode
  | code | comment | doc
  /-- Up to this character. -/
  | text (close : Char)

/-- The code without comments and texts. What's between `#{` and `}` is code. -/
partial def onlyCode (code : String) : String := String.ofList (go [.code] code.toList []).reverse
where
  go (modes : List Mode) (cs out : List Char) : List Char := match modes, cs with
    | _, [] => out
    | .code :: rest, '"' :: '"' :: '"' :: cs => go (.doc :: .code :: rest) cs out
    | .doc :: rest, '"' :: '"' :: '"' :: cs => go rest cs out
    | .doc :: rest, '\\' :: _ :: cs => go (.doc :: rest) cs out
    | .code :: rest, '"' :: cs => go (.text '"' :: .code :: rest) cs (' ' :: out)
    | .code :: rest, '~' :: 's' :: c :: cs => go (.text (if c == '(' then ')' else c) :: .code :: rest) cs (' ' :: out)
    | .code :: rest, '#' :: cs => go (.comment :: .code :: rest) cs out
    | .code :: rest, '{' :: cs => go (.code :: .code :: rest) cs ('{' :: out)
    | .code :: outer :: rest, '}' :: cs => go (outer :: rest) cs ('}' :: out)
    | .comment :: rest, '\n' :: cs => go rest cs ('\n' :: out)
    | .text c :: rest, '\\' :: _ :: cs => go (.text c :: rest) cs out
    | .text c :: rest, '#' :: '{' :: cs => go (.code :: .text c :: rest) cs (' ' :: out)
    | .text c :: rest, d :: cs => if c == d then go rest cs (' ' :: out) else go (.text c :: rest) cs out
    | .code :: rest, c :: cs => go (.code :: rest) cs (c :: out)
    | modes, _ :: cs => go modes cs out

/-- The modules that a piece of code names: each `Agent` in `Agent.find` and `%Agent{…}`. -/
def modulesIn (code : String) : List String :=
  let words := (onlyCode code).toList.splitBy fun a b => (a.isAlphanum || a == '_' || a == '.') == (b.isAlphanum || b == '_' || b == '.')
  ((words.map String.ofList).filter fun w => (w.toList.head?.map (·.isUpper)).getD false).map (fun w => (w.splitOn ".").headD "") |>.eraseDups

/-- A module, after the names that it uses. -/
def module (name : String) (parts : List Format) : Format := f!"defmodule {name} do" ++ nested parts ++ hard ++ "end"

/-- With an empty line between the parts. -/
def spaced (parts : List (List Format)) : List Format := (parts.filter (!·.isEmpty)).flatMap fun p => p ++ [text ""]

/-- `known` has the full name for each module that can be used. -/
def fileOf (known : List (String × String)) (modules : List Format) : String :=
  let code := "\n\n".intercalate (modules.map flat)
  let used := (modulesIn code).filterMap fun m => (known.find? (·.1 == m)).map (·.2)
  let used := (used.eraseDups.toArray.qsort (· < ·)).toList
  let aliases := used.map (s!"alias {·}\n")
  String.join aliases ++ (if aliases.isEmpty then "" else "\n") ++ code ++ "\n"

/-- The modules that generated code can use by their short names. -/
def known : P (List (String × String)) := do
  let program := (← read).program
  let files := program.files.flatMap fun f =>
    let structs := f.decls.filterMap fun d => if d matches .record .. then some (pascal (program.parts d.name)) else none
    (((moduleOf f).splitOn ".").headD "" :: structs).map fun m => (m, s!"{root f}.{m}")
  return files ++ [("Prelude", "DecorumAI.Prelude"), ("Place", "DecorumAI.Place"), ("Wire", "DecorumAI.Core.Wire")]

/-- Functions with the same name in one module. -/
def clashes (f : File) : P (List String) := do
  let program := (← read).program
  let all := f.decls.filterMap fun d => match d with
    | .func _ _ ps .. => some s!"{localName program f d}/{ps.length}"
    | .const .. => some s!"{localName program f d}/0"
    | _ => none
  return all.filter fun n => all.count n > 1

/-- One Lean file: its structs, and then a module for all the rest. -/
def fileCode (f : File) (exported : Lean.NameSet) (more : List (List Format) := []) : P String := do
  let program := (← read).program
  let bad ← clashes f
  unless bad.isEmpty do fail s!"{f.module}, where two functions would have the same name: {", ".intercalate bad.eraseDups}"
  let own (d : Decl) : Bool := pascal (program.parts d.name) == moduleOf f
  let structs ← (f.decls.filter fun d => d matches .record .. && !own d).mapM fun d => do
    return module s!"{root f}.{pascal (program.parts d.name)}" (← struct d)
  let shared ← (f.decls.filter fun d => d matches .record .. && own d).mapM fun d => within d.name do
    match d with
    | .record _ doc fs => return (doc, ← fieldsOfStruct fs false)
    | _ => return (none, [])
  let doc := match f.doc, (shared.head?.bind (·.1)) with
    | some a, some b => some (a ++ "\n\n" ++ b)
    | a, b => a.orElse fun _ => b
  let doc ← within (((f.decls.head?).map (·.name)).getD .anonymous) (note "moduledoc" doc)
  let body ← f.decls.flatMapM (decl exported)
  let last := module s!"{root f}.{moduleOf f}" (spaced ([if doc.isEmpty then [text "@moduledoc false"] else doc] ++ shared.map (·.2) ++ body ++ more))
  return fileOf (← known) (structs ++ (if body.isEmpty && more.isEmpty && shared.isEmpty then [] else [last]))

def print : P (List (String × String)) := do
  let program := (← read).program
  let exported := program.exported
  let files ← coreFiles
  let codes ← files.mapM fun f => return ("/".intercalate f.path ++ ".ex", ← fileCode f exported)
  let wired ← wiredIn files
  let doc := ["@moduledoc \"\"\"", aboutWire, "\"\"\""]
  let wire := module "DecorumAI.Core.Wire" (spaced ([doc.map text] ++ (← wired.flatMapM codec)))
  return codes ++ (← tables) ++ [("wire.ex", fileOf (← known) [wire])]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let exported := program.exported
  let files ← testFiles
  let codes ← files.mapM fun f => return ("/".intercalate f.path ++ ".ex", ← fileCode f exported)
  let own ← wiredIn files
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let args ← ps.zipIdx.mapM fun ((_, t), i) => return s!"Place.item(at, {i}, {← reader false t})"
    return text s!"def call({quote (program.recorded n)}, {if ps.isEmpty then "_at" else "at"}), do: {← writer false r s!"{← valueName n}({", ".intercalate args})"}"
  let types ← (← readable).mapM fun n => do
    let codec ← reader.codec n false
    let name ← reader.wireName n
    return text s!"def again({quote (program.recorded n)}, at), do: at |> {codec}read_{name}() |> {codec}write_{name}()"
  let table (doc : String) (rows : List Format) : List Format := [text s!"@doc \"{doc}\""] ++ rows
  let calls := module "DecorumAI.Conformance.Calls" (spaced ([[text "@moduledoc false"],
    table "Calls a function by its name. The place is the list of arguments." calls,
    table "Reads a type by its name, and writes it again." types] ++ (← own.flatMapM (codec · false))))
  return codes ++ [("calls.ex", fileOf (← known) [calls])]

end Elixir

def elixir : Language where
  name := "elixir"
  names := Elixir.names
  passes := [fun names => Program.mapBodiesM names fun _ _ e => Elixir.prepare e, hoist {}, rename { hides := true }]
  core := "adapters/elixir/lib/decorum_ai/core"
  tests := "adapters/elixir/test/support/generated"
  print := Elixir.print
  printTests := Elixir.printTests
  first := "# Generated from core/ by `lake exe render`. Don't edit it."
  -- After the first time, a few lines still aren't as `mix format` wants them.
  format := some ("elixir", #["-e", ":io.setopts(encoding: :unicode); format = &IO.iodata_to_binary(Code.format_string!(&1)); " ++
    "IO.puts(IO.read(:stdio, :eof) |> format.() |> format.())"])

end Render
