import Render.Language

/-!
# Go

Values are structs, slices and strings, which are copied and never changed. A union is an interface with one struct for each
constructor, an enumeration is a text, and `prelude.Option` is an option. `adapters/go/internal/prelude` has the operations that Go
doesn't have, and `adapters/go/internal/place` reads and writes JSON.

Go has no conditional expression, no pattern matching, and no `{ s with … }`, so the pass `hoist` turns all of these into statements.
-/

namespace Render.Go
open Lean (Name NameSet Format format)
open Std.Format

/-- `ID` and `JSON` rather than `Id` and `Json`. -/
def proper (parts : List String) : String :=
  String.join ((parts.flatMap words).map fun w => if ["id", "json", "url"].contains w then w.toUpper else w.capitalize)

/-- Public functions and types both start with a capital letter. If they have the same name, the function is `TextNormalOf`. -/
def special (p : Program) (n : Name) : Option String :=
  let name := proper (p.parts n)
  if p.entries.contains n && p.decls.any (fun d => d.isType && proper (p.parts d.name) == name) then some (name ++ "Of") else none

def names : Names where
  type := proper
  value := fun isPublic parts => if isPublic then proper parts else camel parts
  field := fun f => proper [f]
  var := fun v => camel [v]
  ctor := fun type c => proper (type ++ [c])
  together := true
  none_ := "none"
  reserved :=
    ["break", "case", "chan", "const", "continue", "default", "defer", "else", "fallthrough", "for", "func", "go", "goto", "if", "import",
     "interface", "map", "package", "range", "return", "select", "struct", "switch", "type", "var",
     "any", "append", "bool", "false", "int64", "len", "max", "min", "nil", "panic", "string", "true",
     "it", "place", "prelude", "slices", "strconv", "strings"]
  special

/-! ## Layout -/

/-- Go wants a comma before a `)` or `}` on a line of its own, so whether something fits on one line is decided here. -/
def listed (open_ close : String) (es : List Format) : Format := open_ ++ nest 2 (hard ++ lines (es.map (· ++ ","))) ++ hard ++ close

def args (es : List Format) : Format :=
  if es.dropLast.any (·.isTall) || (es.map (·.width + 2)).sum > 90 && es.length > 1 && !(es.getLast?.any (·.isTall)) then listed "(" ")" es
  else "(" ++ joinSep es ", " ++ ")"

def callOf (f : String) (es : List Code) : Code := { text := text f ++ args (es.map (·.text)) }

/-! ## Types -/

/-- Go can only have a pointer where a structure contains itself. -/
def isPointer (n : Name) : P Bool := return ((← declOf n) matches some (.record ..)) && (← isEndless n (unions := false))

partial def ty (t : Ty) : P String := do
  match t with
  | .bool => return "bool"
  | .nat | .int => return "int64"
  | .str => return "string"
  | .unit => return "struct{}"
  | .list a => return s!"[]{← ty a}"
  | .opt a => return s!"prelude.Option[{← ty a}]"
  | .pair a b => return s!"prelude.Pair[{← ty a}, {← ty b}]"
  | .fn args r => return s!"func({", ".intercalate (← args.mapM ty)}) {← ty r}"
  | .named n =>
    let star := if ← isPointer n then "*" else ""
    return star ++ (← typeName n)

/-- Whether Go's `==` compares values of this type like Lean does. -/
partial def isComparable (t : Ty) (above : List Name := []) : P Bool := do
  match ← behind t with
  | .list _ | .fn .. => return false
  | .opt a => isComparable a above
  | .pair a b => return (← isComparable a above) && (← isComparable b above)
  | .named n =>
    if above.contains n then return false
    match ← declOf n with
    | some (.record _ _ fs) => fs.allM fun f => isComparable f.type (n :: above)
    | some (.union _ _ cs) => cs.allM fun c => c.fields.allM fun f => isComparable f.type (n :: above)
    | _ => return true
  | _ => return true

mutual

/-- Whether two values are equal. -/
partial def equal (t : Ty) (a b : Code) : P Code := do
  -- `==` and `<` bind equally in Go.
  if ← isComparable t then return infix_ 10 "==" a b
  match ← behind t with
  | .list i => if ← isComparable i then return callOf "slices.Equal" [a, b] else return callOf "slices.EqualFunc" [a, b, ← equalFn i]
  | .opt i => return callOf "prelude.EqualOptions" [a, b, ← equalFn i]
  | .pair x y => return callOf "prelude.EqualPairs" [a, b, ← equalFn x, ← equalFn y]
  | .named _ => return { text := a.at 20 ++ ".Equal" ++ args [b.text] }
  | _ => fail "a comparison of functions"

/-- The same as a function. -/
partial def equalFn (t : Ty) : P Code := do
  match ← behind t, ← isComparable t with
  | .named n, false =>
    let name ← typeName n
    return if ← isPointer n then s!"(*{name}).Equal" else s!"{name}.Equal"
  | _, _ => return f!"func(a, b {← ty t}) bool \{ return {(← equal t "a" "b").text} }"

end

/-- The types that need a method `Equal`, because the core compares their values. -/
def compared : P NameSet := do
  let env ← read
  let used : List Ty := env.program.decls.flatMap fun d => match d with
    | .const _ _ _ e | .func _ _ _ _ e => e.all.filterMap fun
      | .op (.eq t) _ | .op (.ne t) _ | .op (.listContains t) _ => Option.some t
      | _ => Option.none
    | _ => []
  return reachable env.program.decls (used.flatMap (·.names))

/-! ## Expressions and statements -/

/-- Whether Go would take a value for something more special: `0` for an `int`, or a constructor for the struct of its own. -/
def misleads (t : Ty) (e : Ex) : P Bool := do
  match ← behind t, e with
  | .nat, .lit _ | .int, .lit _ | .int, .op .intNeg _ | .int, .op .natToInt _ => return true
  | .named n, .ctor .. => isUnion n
  | _, _ => return false

def isUnionTy (t : Ty) : P Bool := do match ← behind t with | .named n => isUnion n | _ => return false

/-- What Go puts into a field that isn't mentioned. -/
def isZero (c : Code) : Bool :=
  let s := c.text.pretty 100000
  ["\"\"", "0", "false"].contains s || (["[]", "prelude.Option["].any (s.startsWith ·) && s.endsWith "{}" && !(s.splitOn "{").length > 2)

/-- `T{A: a, B: b}`, on several lines if it's long. -/
def literal (type : String) (fields : List Format) : Format :=
  let one := type ++ "{" ++ joinSep fields ", " ++ "}"
  if fields.length < 4 && one.width < 80 && !one.isTall then one else type ++ listed "{" "}" fields

def record (type : String) (fs : List (Field × Code)) : P Code :=
  return literal type ((fs.filter fun (_, c) => !isZero c).map fun (f, c) => f!"{names.field f.name}: {c.text}")

def op (o : Op) (es : List Ex) (cs : List Code) : P Code := do
  let prelude (f : String) : Code := callOf s!"prelude.{f}" cs
  match o, cs with
  | .eq t, [a, b] => equal t a b
  | .ne t, [a, b] => if ← isComparable t then return infix_ 10 "!=" a b else return prefix_ "!" (← equal t a b)
  | .sub, [a, b] => return callOf "max" ["0", infix_ 12 "-" a b]
  | .min, _ => return callOf "min" cs
  | .max, _ => return callOf "max" cs
  | .div, _ => return prelude "Div"
  | .mod, _ => return prelude "Mod"
  | .strAppend, a :: rest => return rest.foldl (infix_ 12 "+") a
  | .strIsEmpty, [a] => return infix_ 10 "==" a "\"\""
  | .strJoin, _ => return callOf "strings.Join" cs
  | .strSplit, _ => return prelude "Split"
  | .strContains, _ => return prelude "Has"
  | .strLower, _ => return prelude "Lower"
  | .strTrim, [a] => return callOf "strings.Trim" [a, "\" \\t\\n\\r\""]
  | .strChars, _ => return prelude "Chars"
  | .strCode, _ => return prelude "CodeOf"
  | .strOfCode, _ => return prelude "CharOf"
  | .strLength, _ => return prelude "Length"
  | .strTake, _ => return prelude "TakeText"
  | .strDrop, _ => return prelude "DropText"
  | .strPieces, _ => return prelude "Pieces"
  | .strTokens, _ => return prelude "Tokens"
  | .strQuote, _ => return prelude "Quote"
  | .strByte, _ => return prelude "ByteAt"
  | .strSorted, _ => return callOf "slices.Sorted" [callOf "slices.Values" cs]
  | .strOfNat, [a] | .strOfInt, [a] => return callOf "strconv.FormatInt" [a, "10"]
  | .listIsEmpty, [a] => return infix_ 10 "==" (callOf "len" [a]) "0"
  | .listLength, [a] => return callOf "int64" [callOf "len" [a]]
  | .listMap, _ => return prelude "Map"
  | .listFilter, _ => return prelude "Filter"
  | .listFilterMap, _ => return prelude "FilterMap"
  | .listFlatMap, _ => return prelude "FlatMap"
  | .listAny, _ => return callOf "slices.ContainsFunc" cs
  | .listAll, _ => return prelude "All"
  | .listFind, _ => return prelude "Find"
  | .listFindSome, _ => return prelude "FindSome"
  | .listTakeWhile, _ => return prelude "TakeWhile"
  | .listZip, _ => return prelude "Zip"
  | .listContains t, [l, a] =>
    if ← isComparable t then return callOf "slices.Contains" cs
    return callOf "slices.ContainsFunc" [l, f!"func(item {← ty t}) bool \{ return {(← equal t "item" a).text} }"]
  | .listFoldl, _ => return prelude "Fold"
  | .listReverse, _ => return prelude "Reverse"
  | .listHead, _ => return prelude "First"
  | .listLast, _ => return prelude "Last"
  | .listTake, _ => return prelude "Take"
  | .listDrop, _ => return prelude "Drop"
  | .listFirst, [l] => return f!"{l.at 20}[0]"
  | .listRest, [l] => return f!"{l.at 20}[1:]"
  | .optIsSome, [a] => return f!"{a.at 20}.OK"
  | .optIsNone, [a] => return prefix_ "!" f!"{a.at 20}.OK"
  | .optGet, [a] => return f!"{a.at 20}.Value"
  | .optGetD, [a, b] => return f!"{a.at 20}.Or({b.text})"
  | .optMap, _ => return prelude "MapOption"
  | .optBind, _ => return prelude "Then"
  | .optOr, [a, b] => return f!"{a.at 20}.OrElse({b.text})"
  | .optToList, [a] => return f!"{a.at 20}.List()"
  | .fst, [a] => return f!"{a.at 20}.First"
  | .snd, [a] => return f!"{a.at 20}.Second"
  | o, cs => match commonOp o cs with
    | some c => return c
    | none => let _ := es; fail s!"the operation {o.name}"

def signature (ps : List (String × Ty)) (r : Ty) : P Format := do
  return args (← ps.mapM fun (n, t) => return f!"{n} {← ty t}") ++ f!" {← ty r}"

def dialect : Dialect where
  style := { long := 0, arms := 2, first := true }
  ty := ty
  call := callOf
  unit := "struct{}{}"
  none_ := fun t => return s!"prelude.Option[{← ty t}]\{}"
  some_ := fun t a => do
    let number := (← behind t) matches .nat | .int
    let type ← if number || (← isUnionTy t) then pure s!"[{← ty t}]" else pure ""
    return callOf s!"prelude.Some{type}" [a]
  list := fun t es => return literal s!"[]{← ty t}" (es.map (·.text))
  append := fun t parts => do
    let own ← parts.mapM fun
      | .items es => return ((literal s!"[]{← ty t}" (es.map (·.text)) : Format) : Code)
      | .all l _ => return l
    return callOf "slices.Concat" own
  pair := fun a b x y => return literal s!"prelude.Pair[{← ty a}, {← ty b}]" [f!"First: {x.text}", f!"Second: {y.text}"]
  record := fun n fs => do record ((if ← isPointer n then "&" else "") ++ (← typeName n)) fs
  update := fun _ _ _ => fail "an update inside an expression"
  copy := some fun name n base fs => do
    let start := if ← isPointer n then f!"{name} := prelude.Copy({base.text})" else f!"{name} := {base.text}"
    return start :: fs.map fun (f, c) => f!"{name}.{names.field f.name} = {c.text}"
  ctor := fun n c fs => do record (← ctorName n c) fs
  enumerator := fun n c => return ← ctorName n c
  field := fun a f => return f!"{a.at 20}.{names.field f}"
  isCtor := fun a n c => return callOf s!"prelude.Is[{← ctorName n c}]" [a]
  part := fun a n c f => return f!"{a.at 20}.({← ctorName n c}).{names.field f}"
  lam := fun ps one body r => do
    let body := match one with
      | some c => [f!"return {c.text}"]
      | none => body
    let head := "func" ++ (← signature ps r) ++ " "
    match body with
    | [l] => if l.width < 60 && !l.isTall then return { text := head ++ "{ " ++ l ++ " }" }
    | _ => pure ()
    return { text := head ++ braces body }
  apply := fun f es => return { text := f.at 20 ++ args (es.map (·.text)) }
  op := op
  let_ := fun n t e v => do
    if ← misleads t e then return f!"var {n} {← ty t} = {v.text}"
    return f!"{n} := {v.text}"
  declare := fun n t => return f!"var {n} {← ty t}"
  assign := fun n v => f!"{n} = {v.text}"
  ret := fun v => f!"return {v.text}"
  if_ := fun c yes no =>
    -- Go takes a `{` in a condition for the start of the block, unless it's in parentheses.
    let c := if ((c.text.pretty 100000).splitOn "{").length > 1 then f!"({c.text})" else c.text
    ifElse f!"if {c}" yes no
  switch := fun on n arms other _ => do
    let own ← arms.mapM fun (c, vars, body) => do
      let binds := vars.map fun (f, v) => f!"{v} := it.{names.field f.name}"
      return (← ctorName n c, vars.isEmpty, lines (binds ++ body))
    let own := (mergeArms own).map fun (names, body) => f!"case {", ".intercalate names}:" ++ nest 2 (hard ++ body)
    let last := f!"default:" ++ nest 2 (hard ++ lines (other.getD ["panic(prelude.Unreachable)"]))
    let head := if ← isEnum n then f!"switch {on.text}"
      else if arms.all fun (_, vars, _) => vars.isEmpty then f!"switch {on.at 20}.(type)"
      else f!"switch it := {on.at 20}.(type)"
    return [head ++ " {" ++ hard ++ lines (own ++ [last]) ++ hard ++ "}"]
  unreachable := "panic(prelude.Unreachable)"
  loop := fun body => "for " ++ braces body
  goOn := "continue"
  together := some fun vs => return f!"{", ".intercalate (vs.map (·.1))} = {joinSep (vs.map (·.2.2.2.text)) ", "}"

/-! ## Declarations -/

def doc (d : Option String) (params : List String) (what : Format) : P Format := do
  return commented ("// " ++ ·) "" "// " "" (← d.mapM (docText · params)) what

/-- What a variable of this type is before it gets a value. -/
def zero (t : Ty) : P Code := do
  match ← behind t with
  | .bool => return "false"
  | .nat | .int => return "0"
  | .str => return "\"\""
  | .list _ | .fn .. => return "nil"
  | .named n =>
    if ← isEnum n then return "\"\""
    if (← isPointer n) || (← isUnion n) then return "nil"
    return f!"{← typeName n}\{}"
  | t => return f!"{← ty t}\{}"

/-- `NewX`, which takes the fields without a default. -/
def maker (n : Name) (fs : List Field) : P (Option Format) := do
  if fs.all (·.default.isNone) then return none
  let t ← typeName n
  let given := fs.filter (·.default.isNone)
  let params ← given.mapM fun f => return (← varName f.name, f.type)
  let values ← fs.mapM fun f => do match f.default with
    | some e => return (f, ← dialect.ex e)
    | none => return (f, (← varName f.name : Code))
  return some (← doc (some s!"New{t} returns a value with the defaults of the core for all other fields.") []
    (f!"func New{t}" ++ (← signature params (.named n)) ++ " " ++ braces [f!"return {(← dialect.record n values).text}"]))

def equality (d : Decl) : P (List Format) := within d.name do
  let same (fs : List Field) (b : String) : P Format := do
    if fs.isEmpty then return "true"
    let tests ← fs.mapM fun f => do
      return (← equal f.type s!"a.{names.field f.name}" s!"{b}.{names.field f.name}").at 6
    return joinSep tests (" &&" ++ hard)
  match d with
  | .record n _ fs =>
    let t := (if ← isPointer n then "*" else "") ++ (← typeName n)
    return [f!"func (a {t}) Equal(b {t}) bool " ++ braces ["return " ++ nest 2 (← same fs "b")]]
  | .union n _ cs => cs.mapM fun c => do
    let name ← ctorName n c.name
    let head := f!"func (a {name}) Equal(b {← typeName n}) bool "
    if c.fields.isEmpty then return head ++ braces [f!"return prelude.Is[{name}](b)"]
    return head ++ braces [f!"other, ok := b.({name})", "return ok &&" ++ nest 2 (hard ++ (← same c.fields "other"))]
  | _ => return []

def decl (compared : NameSet) (d : Decl) : P (List Format) := within d.name do
  let fields (fs : List Field) : P (List Format) := fs.mapM fun f => do
    doc f.doc [] f!"{names.field f.name} {← ty f.type}"
  let equals ← if compared.contains d.name && !(← isComparable (.named d.name)) then equality d else pure []
  match d with
  | .alias n c t => return [← doc c [] f!"type {← typeName n} = {← ty t}"]
  | .enum n c cs =>
    let t ← typeName n
    let cases ← cs.mapM fun c => do doc c.doc [] f!"{← ctorName n c.name} {t} = {quote c.name}"
    return [← doc c [] f!"type {t} string", "const (" ++ nest 2 (hard ++ lines cases) ++ hard ++ ")"]
  | .record n c fs =>
    return (← doc c (fs.map (·.name)) (f!"type {← typeName n} struct " ++ braces (← fields fs))) :: (← maker n fs).toList ++ equals
  | .union n c cs =>
    let t ← typeName n
    let mark := s!"is{t}"
    let own := if equals.isEmpty then [] else [text s!"Equal({t}) bool"]
    let cases ← cs.mapM fun c => do
      doc c.doc (c.fields.map (·.name)) (f!"type {← ctorName n c.name} struct " ++ braces (← fields c.fields))
    let marks ← cs.mapM fun c => return f!"func ({← ctorName n c.name}) {mark}() \{}"
    return (← doc c [] (f!"type {t} interface " ++ braces (text s!"{mark}()" :: own))) :: cases ++ [lines marks] ++ equals
  | .const n c t e =>
    let name ← valueName n
    if d.table?.isSome then return [← doc c [] f!"//go:embed {← tablePath n}\nvar {name} {← ty t}"]
    let body ← dialect.body e
    if let [_] := body then
      let type ← if (← behind t) matches .named _ | .list _ then pure "" else pure s!" {← ty t}"
      return [← doc c [] f!"var {name}{type} = {(← dialect.ex e).text}"]
    return [← doc c [] (f!"var {name} = func() {← ty t} " ++ braces body ++ "()")]
  | .func n c ps r e => withVars ps do
    let ps ← ps.mapM fun (x, t) => return (← varName x, t)
    return [← doc c (ps.map (·.1)) (f!"func {← valueName n}" ++ (← signature ps r) ++ " " ++ braces (← dialect.body e))]

/-! ## JSON -/

/-- The function that reads a type, and the one that writes it. -/
partial def codecs (t : Ty) : P (String × String) := do
  match ← behind t with
  | .bool => return ("place.Flag", "place.WriteFlag")
  | .nat => return ("place.Nat", "place.WriteInt")
  | .int => return ("place.Int", "place.WriteInt")
  | .str => return ("place.Text", "place.WriteText")
  | .list a => let (r, w) ← codecs a; return (s!"place.List({r})", s!"place.WriteList({w})")
  | .opt a => let (r, w) ← codecs a; return (s!"place.Option({r})", s!"place.WriteOption({w})")
  | .pair a b =>
    let ((r, w), (r', w')) := (← codecs a, ← codecs b)
    return (s!"place.Pair({r}, {r'})", s!"place.WritePair({w}, {w'})")
  | .named n => return (s!"Decode{← typeName n}", s!"Encode{← typeName n}")
  | .unit | .fn .. => fail "a type that JSON doesn't have"

/-- The type that is JSON itself. -/
def json (n : Name) (t : String) : P (List Format) := do
  let (field, number) ← jsonShape
  let made (c value : String) : P Format := return f!"return {← ctorName n c}\{{names.field (field c)}: {value}}"
  let entry := s!"prelude.Pair[string, {t}]"
  let write (c : String) (body : List Format) : P Format := return f!"case {← ctorName n c}:" ++ nest 2 (hard ++ lines body)
  let x (c : String) := s!"x.{names.field (field c)}"
  return [
    f!"func Decode{t}(at place.Place) {t} " ++ braces ["switch at.Shape() {" ++ hard ++ lines [
      "case place.IsNull:" ++ nest 2 (hard ++ f!"return {← ctorName n "null"}\{}"),
      "case place.IsFlag:" ++ nest 2 (hard ++ (← made "bool" "place.Flag(at)")),
      "case place.IsNumber:" ++ nest 2 (hard ++ (← made "num" s!"{← valueName number}(at.Number())")),
      "case place.IsText:" ++ nest 2 (hard ++ (← made "str" "place.Text(at)")),
      "case place.IsList:" ++ nest 2 (hard ++ (← made "list" s!"place.List(Decode{t})(at)")),
      "default:" ++ nest 2 (hard ++ lines [
        text s!"var fields []{entry}",
        "for name, value := range at.Fields() " ++ braces [text s!"fields = append(fields, {entry}\{First: name, Second: Decode{t}(value)})"],
        ← made "obj" "fields"])] ++ hard ++ "}"],
    f!"func Encode{t}(to *place.Writer, x {t}) " ++ braces ["switch x := x.(type) {" ++ hard ++ lines [
      ← write "null" ["to.Null()"],
      ← write "bool" [f!"place.WriteFlag(to, {x "bool"})"],
      ← write "num" [f!"to.Number({x "num"})"],
      ← write "str" [f!"place.WriteText(to, {x "str"})"],
      ← write "list" [f!"place.WriteList(Encode{t})(to, {x "list"})"],
      ← write "obj" ["to.Open()", f!"for _, field := range {x "obj"} " ++ braces [text s!"Encode{t}(to.Name(field.First), field.Second)"], "to.Close()"]]
      ++ hard ++ "}"]]

def codec (d : Decl) : P (List Format) := within d.name do
  let only (names : List String) : Format := "at.Only" ++ args (names.map fun n => text (quote n))
  let reads (fs : List Field) : P (List Format) := fs.mapM fun f => do
    let (r, _) ← codecs f.type
    let get := if f.default.isSome then callOf "place.FieldOr" ["at", quote f.name, r, s!"other.{names.field f.name}"]
      else callOf "place.Field" ["at", quote f.name, r]
    return f!"{names.field f.name}: {get.text}"
  -- The defaults come from `NewX`. That way, a recording that leaves out a field checks them.
  let others (t : String) (fs : List Field) : P (List Format) := do
    if fs.all (·.default.isNone) then return []
    let nothing ← (fs.filter (·.default.isNone)).mapM fun f => return (← zero f.type).at 2
    return [f!"other := New{t}" ++ args nothing]
  let writes (fs : List Field) : P (List Format) := fs.mapM fun f => do
    return f!"{(← codecs f.type).2}(to.Name({quote f.name}), x.{names.field f.name})"
  match d with
  | .record n _ fs =>
    let t ← typeName n
    let pointer ← isPointer n
    return [
      f!"func Decode{t}(at place.Place) {← ty (.named n)} " ++
        braces ([only (fs.map (·.name))] ++ (← others t fs) ++ ["return " ++ literal ((if pointer then "&" else "") ++ t) (← reads fs)]),
      f!"func Encode{t}(to *place.Writer, x {← ty (.named n)}) " ++ braces ([text "to.Open()"] ++ (← writes fs) ++ [text "to.Close()"])]
  | .enum n _ cs =>
    let t ← typeName n
    return [
      f!"func Decode{t}(at place.Place) {t} " ++ braces [f!"return {t}(at.OneOf" ++ args (cs.map fun c => text (quote c.name)) ++ ")"],
      f!"func Encode{t}(to *place.Writer, x {t}) " ++ braces ["place.WriteText(to, string(x))"]]
  | .union n _ cs =>
    let t ← typeName n
    if ← isJson n then return ← json n t
    let arms ← cs.mapM fun c => return f!"case {quote c.name}:" ++ nest 2 (hard ++ lines [
      only ("kind" :: c.fields.map (·.name)), "return " ++ literal (← ctorName n c.name) (← reads c.fields)])
    let out ← cs.mapM fun c => return f!"case {← ctorName n c.name}:" ++ nest 2 (hard ++ lines
      (f!"place.WriteText(to.Name(\"kind\"), {quote c.name})" :: (← writes c.fields)))
    let own := if cs.all (·.fields.isEmpty) then "" else "x := "
    return [
      f!"func Decode{t}(at place.Place) {t} " ++ braces ["switch at.Kind" ++ args (cs.map fun c => text (quote c.name)) ++ " {" ++ hard ++ lines arms ++ hard ++ "}",
        "return nil"],
      f!"func Encode{t}(to *place.Writer, x {t}) " ++ braces ["to.Open()", f!"switch {own}x.(type) " ++ "{" ++ hard ++ lines out ++ hard ++ "}", "to.Close()"]]
  | _ => return []

/-! ## Files -/

def base : String := "github.com/decorumhq/decorum/adapters/go/internal"

def fileOf (package : String) (about : Option String) (body : List Format) (dot : List String := []) (isMain := false) : String :=
  let code := "\n\n".intercalate (body.map (·.pretty 110))
  let used := identifiers code
  let standard := (["slices", "strconv", "strings"].filter used.contains).map quote
  let standard := if (code.splitOn "//go:embed").length > 1 then "_ \"embed\"" :: standard else standard
  let own := (["place", "prelude"].filter used.contains).map (fun p => quote s!"{base}/{p}") ++ dot.map (fun p => s!". {quote s!"{base}/{p}"}")
  let imports := match standard, own with
    | [], [] => ""
    | _, _ => "import (\n" ++ "\n\n".intercalate ([standard, own].filterMap fun l => if l.isEmpty then none else some ("\n".intercalate l)) ++ "\n)\n\n"
  let about := match about with
    | some d => marked "// " d ++ (if isMain then "\n" else "\n\n")
    | none => ""
  about ++ s!"package {package}\n\n" ++ imports ++ code ++ "\n"

/-- All files are in one package. Go gives a meaning to some endings, such as `_test`. -/
def fileName (f : File) : String :=
  let name := "_".intercalate f.path
  let last := (name.splitOn "_").getLastD ""
  (if ["test", "linux", "darwin", "windows", "js", "wasm", "unix", "arm", "arm64", "amd64", "android", "ios"].contains last then name ++ "_core" else name) ++ ".go"

def about : String := "Package core decides what happens in a conversation. It's written and proved in Lean, and printed from there.\n
States share what's the same in both, so nothing in them may be changed. Appending to one of their lists would do that, too.\n
This file reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is."

def print : P (List (String × String)) := do
  let files ← coreFiles
  let compared ← compared
  let codes ← files.mapM fun f => return (fileName f, fileOf "core" (← f.doc.mapM (docText ·)) (← f.decls.flatMapM (decl compared)))
  let wired ← wiredIn files
  return codes ++ (← tables) ++ [("wire.go", fileOf "core" (some about) (← wired.flatMapM codec) (isMain := true))]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let compared ← compared
  let codes ← (← testFiles).mapM fun f => do
    let own ← wiredIn [f]
    return (fileName f, fileOf "cases" (← f.doc.mapM (docText ·)) ((← f.decls.flatMapM (decl compared)) ++ (← own.flatMapM codec)) ["core"])
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let args ← ps.zipIdx.mapM fun ((_, t), i) => return s!"place.Item(at, {i}, {(← codecs t).1})"
    let name ← valueName n
    let call := if ps.isEmpty then name else s!"{name}({", ".intercalate args})"
    return text s!"{quote (program.recorded n)}: func(at place.Place, to *place.Writer) \{ {(← codecs r).2}(to, {call}) },"
  let types ← (← readable).mapM fun n => return text s!"{quote (program.recorded n)}: place.Again(Decode{← typeName n}, Encode{← typeName n}),"
  let table (doc name : String) (rows : List Format) : Format :=
    lines [text s!"// {doc}", text s!"var {name} = map[string]func(at place.Place, to *place.Writer)" ++ braces rows]
  return codes ++ [("calls.go", fileOf "cases" none [
    table "Calls has every function that a recording can call. The place is the list of arguments." "Calls" calls,
    table "Types has every type that a recording can read, and writes the value again." "Types" types] ["core"])]

end Go

def go : Language where
  name := "go"
  names := Go.names
  passes := [questions, loops, hoist { conditionals := true, updates := true }, rename {}]
  core := "adapters/go/internal/core"
  tests := "adapters/go/internal/conformance/cases"
  first := "// Code generated from core/ by `lake exe render`. DO NOT EDIT."
  print := Go.print
  printTests := Go.printTests
  format := some ("gofmt", #["-s"])

end Render
