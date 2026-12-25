import Render.Language

/-!
# C++

Structures are structs, and a union is a struct around a `std::variant` with one struct for each constructor. Each Lean file becomes a header
with its types and the functions that others call, and a source file with the rest. `adapters/cpp/src` has the operations that C++
doesn't have, the lists, and what reads and writes JSON.

Two things need care:

* A frame has room for everything that a function ever holds. So values are only copied if they change, anything that's already in a
  variable is a reference, and large branches are functions of their own (`split`).
* A type can't have itself inside, so it's behind a `Far` there, which is a pointer that behaves like an option.
-/

namespace Render.Cpp
open Lean (Name NameSet Format format)
open Std.Format

/-! ## Names -/

def keywords : List String :=
  ["alignas", "alignof", "and", "and_eq", "asm", "auto", "bitand", "bitor", "bool", "break", "case", "catch", "char", "char8_t", "char16_t",
   "char32_t", "class", "co_await", "co_return", "co_yield", "compl", "concept", "const", "const_cast", "consteval", "constexpr", "constinit",
   "continue", "decltype", "default", "delete", "do", "double", "dynamic_cast", "else", "enum", "explicit", "export", "extern", "false", "float",
   "for", "friend", "goto", "if", "inline", "int", "long", "mutable", "namespace", "new", "noexcept", "not", "not_eq", "nullptr", "operator",
   "or", "or_eq", "private", "protected", "public", "register", "reinterpret_cast", "requires", "return", "short", "signed", "sizeof", "static",
   "static_assert", "static_cast", "struct", "switch", "template", "this", "thread_local", "throw", "true", "try", "typedef", "typeid",
   "typename", "union", "unsigned", "using", "virtual", "void", "volatile", "wchar_t", "while", "xor", "xor_eq",
   -- Macros of the standard library.
   "assert", "errno", "stderr", "stdin", "stdout"]

/-- Types of `adapters/cpp/src`. -/
def taken : List String := ["Far", "Json", "List", "Place", "Writer"]

def type (parts : List String) : String := avoid taken (pascal parts)

def names : Names where
  type := type
  value := fun _ parts => snake parts
  field := fun f => avoid keywords (snake [f])
  var := fun v => snake [v]
  -- Inside of a struct, its name means the constructor.
  ctor := fun t c => s!"{type t}::{avoid [type t] (pascal [c])}"
  enumerator := fun t c => s!"{type t}::{avoid keywords (snake [c])}"
  none_ := "std::nullopt"
  -- The rest is used by the generated code.
  reserved := keywords ++ ["at", "core", "decorum", "it", "prelude", "read", "std", "to", "write"]

/-- `Is` for `Test::Is`. -/
def short (name : String) : String := (name.splitOn "::").getLastD ""

/-! ## Types -/

/-- `hidden` are the names that mean something else at this place. -/
partial def ty (t : Ty) (hidden : List String := []) : P String := do
  let known (package name : String) : String := if hidden.contains name then s!"{package}::{name}" else name
  match ← behind t with
  | .bool => return "bool"
  | .nat | .int => return "std::int64_t"
  | .str => return "std::string"
  | .unit => return "std::monostate"
  | .list a =>
    if (← behind a) matches .bool then fail "a list of booleans, which are bits in a std::vector and can't be pointed to"
    return s!"{known "decorum" "List"}<{← ty a hidden}>"
  | .opt a => return s!"std::optional<{← ty a hidden}>"
  | .pair a b => return s!"std::pair<{← ty a hidden}, {← ty b hidden}>"
  | .fn as r => return s!"std::function<{← ty r hidden}({", ".intercalate (← as.mapM (param · hidden))})>"
  | .named n => return known "core" (← typeName n)
where
  param (t : Ty) (hidden : List String) : P String := do
    let name ← ty t hidden
    return if ← isScalar t then name else s!"const {name}&"

/-- Whether a union has itself inside in any way, also in a list. -/
def isDeep (n : Name) : P Bool := do
  (← ctorsOf n).anyM fun c => c.fields.anyM fun f => contains f.type n

/-- The type of a field of the structure `n`. -/
def fieldType (n : Name) (t : Ty) : P String := do
  if !(← isEndless n) then return ← ty t
  match ← behind t with
  | .opt a =>
    if (← behind a) == .named n then return s!"Far<{← typeName n}>"
  | _ => pure ()
  return ← ty t

/-! ## Expressions and statements -/

/-- A value with its type in front: `Item{.data = data}`. -/
def literal (type : String) (es : List Format) : Format := text type ++ delimited "{" "}" soft es

/-- A member of a value. An option that isn't empty is printed as `*x`, and then it's `x->`. -/
def member (a : Code) (name : Format) : Code :=
  let whole := a.text.pretty 100000
  if a.prec == 15 && whole.startsWith "*" then f!"{(whole.drop 1).toString}->{name}" else f!"{a.at 20}.{name}"

/-- The head of a function is long in C++, so it often doesn't fit behind the other arguments. -/
def callOf (f : String) (es : List Code) : Code :=
  let heads := es.map fun e => (((e.text.pretty 100000).splitOn "\n").headD "").length + 2
  if f.length + heads.sum > 80 then text f ++ delimited "(" ")" soft (es.map (·.text)) else Render.callOf f es

def op (o : Op) (es : List Ex) (cs : List Code) : P Code := do
  let prelude (f : String) : Code := callOf s!"prelude::{f}" cs
  match o, cs with
  | .eq _, [a, b] => return infix_ 9 "==" a b
  | .ne _, [a, b] => return infix_ 9 "!=" a b
  -- Compilers warn about `a && b || c` without parentheses.
  | .or, [a, b] =>
    let safe (c : Code) : Code := if c.prec == 5 then f!"({c.text})" else c
    return infix_ 4 "||" (safe a) (safe b)
  | .sub, _ => return prelude "minus"
  | .min, _ => return prelude "min"
  | .max, _ => return prelude "max"
  | .div, _ => return prelude "div"
  | .mod, _ => return prelude "mod"
  | .strAppend, _ => return prelude "cat"
  | .strIsEmpty, [a] | .listIsEmpty, [a] => return member a "empty()"
  | .strJoin, _ => return prelude "join"
  | .strSplit, _ => return prelude "split"
  | .strContains, _ => return prelude "has"
  | .strLower, _ => return prelude "lower"
  | .strTrim, _ => return prelude "trim"
  | .strChars, _ => return prelude "chars"
  | .strCode, _ => return prelude "code_of"
  | .strOfCode, _ => return prelude "char_of"
  | .strLength, _ => return prelude "length"
  | .strTake, _ => return prelude "take_text"
  | .strDrop, _ => return prelude "drop_text"
  | .strPieces, _ => return prelude "pieces"
  | .strTokens, _ => return prelude "tokens"
  | .strQuote, _ => return prelude "quote"
  | .strByte, _ => return prelude "byte_at"
  | .strSorted, _ => return prelude "sorted"
  | .strOfNat, _ | .strOfInt, _ => return callOf "std::to_string" cs
  | .listLength, _ => return prelude "size"
  | .listMap, _ => return prelude "map"
  | .listFilter, _ => return prelude "filter"
  | .listFilterMap, _ => return prelude "filter_map"
  | .listFlatMap, _ => return prelude "flat_map"
  | .listAny, _ => return prelude "any"
  | .listAll, _ => return prelude "all"
  | .listFind, _ => return prelude "find"
  | .listFindSome, _ => return prelude "find_some"
  | .listTakeWhile, _ => return prelude "take_while"
  | .listZip, _ => return prelude "zip"
  | .listContains _, _ => return prelude "contains"
  | .listFoldl, _ =>
    let [_, _, z] := es | fail "a fold with other arguments"
    return callOf s!"prelude::fold<{← ty (← Render.typeOf z)}>" cs
  | .listReverse, _ => return prelude "reverse"
  | .listHead, _ => return prelude "first"
  | .listLast, _ => return prelude "last"
  | .listTake, _ => return prelude "take"
  | .listDrop, _ => return prelude "drop"
  | .listFirst, [l] => return member l "front()"
  | .listRest, [l] => return callOf "prelude::drop" [l, "1"]
  | .optIsSome, [a] => return member a "has_value()"
  | .optIsNone, [a] => return prefix_ "!" (member a "has_value()")
  | .optGet, [a] => return prefix_ "*" a
  | .optGetD, [a, b] =>
    if (es[1]?.map (·.cheap)).getD false then return member a ("value_or" ++ args [b.text])
    return callOf "prelude::value_or" [a, f!"[&] \{ return {b.text}; }"]
  | .optOr, [a, b] => return callOf "prelude::either" [a, f!"[&] \{ return {b.text}; }"]
  | .optMap, _ => return prelude "map_some"
  | .optBind, _ => return prelude "and_then"
  | .optToList, _ => return prelude "list_of"
  | .fst, [a] => return member a "first"
  | .snd, [a] => return member a "second"
  | o, cs => match commonOp o cs with
    | some c => return c
    | none => fail s!"the operation {o.name}"

/-- `x`, if it isn't a value of its own but a part of a variable. -/
def reference (t : Ty) (n : String) (v : Format) : P Format := do
  let type ← ty t
  return if ← isScalar t then f!"const {type} {n} = {v};" else f!"const {type}& {n} = {v};"

/-- A `switch` for an enumeration, and for a union one `if` after the other. -/
def switch (on : Code) (n : Name) (arms : List (String × List (Field × String) × List Format)) (other : Option (List Format)) (returns : Bool) :
    P (List Format) := do
  let last := other.getD ["prelude::unreachable();"]
  if ← isEnum n then
    let end_ : List Format := if returns then [] else ["break;"]
    -- Variables of a `case` need a block around them.
    let block (body : List Format) : Format := if body.length < 2 then nest 2 (hard ++ lines (body ++ end_)) else " " ++ braces (body ++ end_)
    let cases ← arms.mapM fun (c, _, body) => return (← ctorName n c, true, block body)
    let own := (mergeArms cases).map fun (names, body) => lines (names.map fun c => f!"case {c}:") ++ body
    let last := if other.isSome then block last else nest 2 (hard ++ lines last)
    return [f!"switch ({on.text}) \{" ++ hard ++ lines (own ++ ["default:" ++ last]) ++ hard ++ "}"]
  let on := on.text.pretty 100000
  let own ← arms.mapM fun (c, vars, body) => do
    let name ← ctorName n c
    let binds ← vars.mapM fun (f, v) => reference f.type v f!"it->{names.field f.name}"
    let test := if vars.isEmpty then s!"prelude::is<{name}>({on})" else s!"const auto* it = prelude::get<{name}>({on})"
    return (test, vars.isEmpty, braces (binds ++ body))
  let own := (mergeArms own).map fun (tests, body) => f!"if ({nest 4 (joinSep tests (" ||" ++ line))}) " ++ body
  return [joinSep own " else " ++ (if last.isEmpty then nil else " else " ++ braces last)]

def dialect : Dialect where
  ty := ty
  call := callOf
  unit := "std::monostate{}"
  none_ := fun t => return f!"std::optional<{← ty t}>()"
  some_ := fun t a => return callOf s!"std::optional<{← ty t}>" [a]
  list := fun t es => return literal s!"List<{← ty t}>" (es.map (·.text))
  append := fun t parts => do
    let t ← ty t
    return callOf s!"prelude::append<{t}>" (parts.map fun
      | .items es => literal s!"List<{t}>" (es.map (·.text))
      | .all l _ => l)
  pair := fun a b x y => return literal s!"std::pair<{← ty a}, {← ty b}>" [x.text, y.text]
  defaults := true
  record := fun n fs => return literal (← typeName n) (fs.map fun (f, c) => f!".{names.field f.name} = {c.text}")
  update := fun _ _ _ => fail "an update inside an expression"
  copy := some fun name n base fs => do
    return f!"{← typeName n} {name} = {base.text};" :: fs.map fun (f, c) => f!"{name}.{names.field f.name} = {c.text};"
  -- With the type of the union in front, because `c ? Test::Is{} : Test::Known{}` has no type.
  ctor := fun n c fs => do
    let own := literal (← ctorName n c) (fs.map fun (f, c) => f!".{names.field f.name} = {c.text}")
    return f!"{← typeName n}\{{own}}"
  enumerator := fun n c => return ← ctorName n c
  field := fun a f => return member a (names.field f)
  isCtor := fun a n c => return callOf s!"prelude::is<{← ctorName n c}>" [a]
  part := fun a n c f => return f!"{(callOf s!"prelude::as<{← ctorName n c}>" [a]).text}.{names.field f}"
  const := fun n => s!"{n}()"
  lam := fun ps one body r => do
    let used := identifiers ((lines (body ++ (one.map (·.text)).toList)).pretty 110)
    let ps ← ps.mapM fun (x, t) => return (← ty.param t []) ++ (if used.contains x then s!" {x}" else "")
    -- C++ would take `"no"` for a pointer, and `1` for an `int`.
    let result ← if (← behind r) matches .bool then pure "" else pure s!" -> {← ty r}"
    let head := s!"[&]({", ".intercalate ps}){result} "
    match one with
    | some c => return { text := head ++ group ("{" ++ nest 2 (line ++ "return " ++ whole c ++ ";") ++ line ++ "}") }
    | none => return { text := head ++ braces body }
  op := op
  textTakesNumbers := true
  let_ := fun n t e v => do
    if e.isPlace then reference t n v.text else return f!"{if (← behind t) matches .fn .. then "const " else ""}{← ty t} {n} = {v.text};"
  declare := fun n t => return f!"{← ty t} {n}\{};"
  switch := switch
  unreachable := "prelude::unreachable();"
  -- A new value can be a part of an old one, so all of them are worked out before the first one is assigned.
  together := some fun vs => do
    match vs with
    | [(n, t, e, v)] =>
      let isPart := !(← isScalar t) && (e.isPlace || e matches .ite ..)
      let value ← if isPart then pure f!"{← ty t}({v.text})" else pure v.text
      return f!"{n} = {value};"
    | vs =>
      let types ← vs.mapM fun (_, t, _) => ty t
      let new := callOf s!"std::tuple<{", ".intercalate types}>" (vs.map (·.2.2.2))
      return f!"std::tie({", ".intercalate (vs.map (·.1))}) = {new.text};"

/-! ## Declarations -/

def doc (d : Option String) (params : List String) (what : Format) : P Format := do
  return commented ("/// " ++ ·) "" "/// " "" (← d.mapM (docText · params)) what

def equality (t : String) : Format := text s!"bool operator==(const {t}&) const = default;"

def typeDecl (d : Decl) : P (List Format) := within d.name do
  match d with
  | .enum n c cs =>
    let cases ← cs.mapM fun c => do doc c.doc [] f!"{short (← ctorName n c.name)},"
    return [← doc c [] (f!"enum class {← typeName n} " ++ braces cases ++ ";")]
  | .record n c fs =>
    let t ← typeName n
    let fields ← fs.mapM fun f => do
      let default ← f.default.mapM fun
        | .none _ => return text " = std::nullopt"
        | .list _ [] => return " = {}"
        | e => return f!" = {(← dialect.ex e).text}"
      doc f.doc (fs.map (·.name)) f!"{← fieldType n f.type} {names.field f.name}{default.getD nil};"
    return [← doc c (fs.map (·.name)) (f!"struct {t} " ++ braces (fields ++ [text "", equality t]) ++ ";")]
  | .union n c cs =>
    let t ← typeName n
    let all ← cs.mapM fun c => return short (← ctorName n c.name)
    let deep ← isDeep n
    let cases ← cs.mapM fun c => do
      let name ← ctorName n c.name
      let own := short name
      let fields ← c.fields.mapM fun f => do doc f.doc [] f!"{← ty f.type all} {names.field f.name};"
      doc c.doc (c.fields.map (·.name)) (f!"struct {if deep then name else own} " ++
        braces (fields ++ (if fields.isEmpty then [] else [""]) ++ [equality own]) ++ ";")
    let variant := "std::variant" ++ delimited "<" ">" soft (all.map text)
    if !deep then
      return [← doc c [] (f!"struct {t} " ++ braces (cases.flatMap (fun c => [c, text ""]) ++ [variant ++ " value;", text "", equality t]) ++ ";")]
    -- The structs inside need the whole union, so they come after it. And only after them can two values be compared.
    return (← doc c [] (f!"struct {t} " ++
      braces (all.map (fun c => f!"struct {c};") ++ [text "", "Far<" ++ variant ++ "> value;", text "",
        text s!"bool operator==(const {t}& x) const;"]) ++ ";")) :: cases ++
      [f!"inline bool {t}::operator==(const {t}& x) const " ++ braces ["return value == x.value;"]]
  | _ => return []

/-- Visual Studio refuses more than 16,380 bytes in one piece, but it puts pieces together. -/
def quoteLong (s : String) : String :=
  let rec pieces (cs : List Char) : Nat → List String
    | 0 => []
    | n + 1 => if cs.isEmpty then [] else quote (String.ofList (cs.take 4000)) :: pieces (cs.drop 4000) n
  if s.length ≤ 4000 then quote s else "\n".intercalate (pieces s.toList (s.length / 4000 + 1))

/-- The line that declares a function or a constant, without the end. -/
def signature (d : Decl) : P Format := do
  match d with
  | .const n _ t _ => return f!"const {← ty t}& {← valueName n}()"
  | .func n _ ps r e => withVars ps do
    if (← behind r) matches .fn .. then fail "a function as a result, which would refer to variables that are gone"
    let params ← ps.mapM fun (x, t) => do
      let type ← if e.changes x then ty t else ty.param t []
      return text s!"{if e.count x == 0 then "[[maybe_unused]] " else ""}{type} {← varName x}"
    return f!"{← ty r} {← valueName n}" ++ delimited "(" ")" soft params
  | _ => fail "a type as a function"

def declared (d : Decl) : P Format := within d.name do
  let about : Option String × List String := match d with
    | .func _ c ps .. => (c, ps.map (·.1))
    | .const _ c .. => (c, [])
    | _ => (none, [])
  doc about.1 about.2 ((← signature d) ++ ";")

/-- The function itself. The comment is in the header if there's one for it. -/
def defined (isPublic : Bool) (d : Decl) : P Format := within d.name do
  -- Compilers put a function that's only called once into the one that calls it. Then its variables take up room there as well, even while
  -- something else runs.
  let isLarge : Bool ← match d with
    | .func _ _ _ r _ => pure (!(← isPlain r) && !(← isScalar r))
    | _ => pure false
  let mark := (if isLarge then "DECORUM_APART " else "") ++ if isPublic then "" else "static "
  match d with
  | .const _ c t e =>
    let value ← if let some s := d.table? then pure (text (quoteLong s)) else if e.isStatement then pure ("[] " ++ braces (← dialect.body e) ++ "()") else pure (← dialect.ex e).text
    let code := mark ++ (← signature d) ++ " " ++ braces [f!"static const {← ty t} it = {value};", "return it;"]
    if isPublic then return code else doc c [] code
  | .func _ c ps _ e => withVars ps do
    let code := mark ++ (← signature d) ++ " " ++ braces (← dialect.body e)
    if isPublic then return code else doc c (ps.map (·.1)) code
  | _ => fail "a type as a function"

/-! ## JSON -/

/-- The function that reads a type, and the one that writes it. -/
partial def codecs (t : Ty) : P (String × String) := do
  match ← behind t with
  | .bool => return ("read::flag", "write::flag")
  | .nat => return ("read::nat", "write::number")
  | .int => return ("read::integer", "write::number")
  | .str => return ("read::text", "write::text")
  | .list a => let (r, w) ← codecs a; return (s!"read::list({r})", s!"write::list({w})")
  | .opt a => let (r, w) ← codecs a; return (s!"read::option({r})", s!"write::option({w})")
  | .pair a b =>
    let ((r, w), (r', w')) := (← codecs a, ← codecs b)
    return (s!"read::pair({r}, {r'})", s!"write::pair({w}, {w'})")
  | .named n => let t := snake (← parts n); return (s!"read_{t}", s!"write_{t}")
  | .unit | .fn .. => fail "a type that JSON doesn't have"

/-- The heads of both functions. -/
def codecHeads (n : Name) : P (String × String) := do
  let (read, write) ← codecs (.named n)
  return (s!"{← typeName n} {read}(const Place& at)", s!"void {write}(Writer& to, {← ty.param (.named n) []} x)")

/-- The type that is JSON itself. -/
def json (n : Name) : P (List Format) := do
  let (field, number) ← jsonShape
  let t ← typeName n
  let (readHead, writeHead) ← codecHeads n
  let (read, write) ← codecs (.named n)
  let made (c value : String) : P Format := do
    let own := if c == "null" then "{}" else s!"\{.{names.field (field c)} = {value}}"
    return f!"return {t}\{{← ctorName n c}{own}};"
  let case_ (shape c value : String) : P Format := return f!"case Json::Kind::{shape}:" ++ nest 2 (hard ++ (← made c value))
  let branch (c way : String) : P Format := do
    let body : Format := f!"return {way}(to, it->{names.field (field c)});"
    return f!"if (const auto* it = prelude::get<{← ctorName n c}>(x)) " ++ braces [body]
  return [
    text readHead ++ " " ++ braces ["switch (at.value().kind) {" ++ hard ++ lines [
      ← case_ "none" "null" "",
      ← case_ "flag" "bool" "read::flag(at)",
      ← case_ "number" "num" s!"{← valueName number}(at.value().text)",
      ← case_ "text" "str" "read::text(at)",
      ← case_ "items" "list" s!"read::list({read})(at)",
      ← case_ "fields" "obj" s!"at.fields({read})",
      "default:" ++ nest 2 (hard ++ "prelude::unreachable();")] ++ hard ++ "}"],
    text writeHead ++ " " ++ braces [
      ← branch "bool" "write::flag",
      ← branch "num" "write::raw",
      ← branch "str" "write::text",
      ← branch "list" s!"write::list({write})",
      ← branch "obj" s!"write::fields({write})",
      "to.raw(\"null\");"]]

def codec (d : Decl) : P (List Format) := within d.name do
  let quoted (names : List String) : Format := "(" ++ delimited "{" "}" soft (names.map fun n => text (quote n)) ++ ")"
  let reads (fs : List Field) : P (List Format) := fs.mapM fun f => do
    let (r, _) ← codecs f.type
    let value := if f.default.isSome then callOf "at.field_or" [quote f.name, r, s!"other.{names.field f.name}"]
      else callOf "at.field" [quote f.name, r]
    return f!".{names.field f.name} = {value.text}"
  -- The defaults come from the type itself. That way, a recording that leaves out a field checks them.
  let others (t : String) (fs : List Field) : List Format :=
    if fs.any (·.default.isSome) then [f!"const {t} other\{};"] else []
  let writes (fs : List Field) (x : String) : P (List Format) := fs.mapM fun f => do
    return (callOf "to.field" [quote f.name, s!"{x}{names.field f.name}", (← codecs f.type).2]).text ++ ";"
  let chain (tests : List Format) : Format := joinSep tests " else "
  match d with
  | .record n _ fs =>
    let (readHead, writeHead) ← codecHeads n
    return [
      text readHead ++ " " ++ braces (["at.only" ++ quoted (fs.map (·.name)) ++ ";"] ++ others (← typeName n) fs ++
        ["return " ++ literal (← typeName n) (← reads fs) ++ ";"]),
      text writeHead ++ " " ++ braces ([text "to.open();"] ++ (← writes fs "x.") ++ [text "to.close();"])]
  | .enum n _ cs =>
    let (readHead, writeHead) ← codecHeads n
    let ins ← cs.mapM fun c => return f!"if (name == {quote c.name}) return {← ctorName n c.name};"
    let outs ← cs.mapM fun c => return f!"case {← ctorName n c.name}:" ++ nest 2 (hard ++ f!"return to.text({quote c.name});")
    return [
      text readHead ++ " " ++ braces (["const std::string& name = at.one_of" ++ quoted (cs.map (·.name)) ++ ";"] ++ ins ++ [text "prelude::unreachable();"]),
      text writeHead ++ " " ++ braces ["switch (x) {" ++ hard ++ lines outs ++ hard ++ "}"]]
  | .union n _ cs =>
    if ← isJson n then return ← json n
    let t ← typeName n
    let (readHead, writeHead) ← codecHeads n
    let ins ← cs.mapM fun c => do
      let name ← ctorName n c.name
      return f!"if (kind == {quote c.name}) " ++ braces (["at.only" ++ quoted ("kind" :: c.fields.map (·.name)) ++ ";"] ++ others name c.fields ++
        [f!"return {t}\{" ++ literal name (← reads c.fields) ++ "};"])
    let outs ← cs.mapM fun c => do
      let name ← ctorName n c.name
      let test := if c.fields.isEmpty then f!"prelude::is<{name}>(x)" else f!"const auto* it = prelude::get<{name}>(x)"
      return f!"if ({test}) " ++ braces (f!"to.kind({quote c.name});" :: (← writes c.fields "it->"))
    return [
      text readHead ++ " " ++ braces (["const std::string& kind = at.kind" ++ quoted (cs.map (·.name)) ++ ";"] ++ ins ++ [text "prelude::unreachable();"]),
      text writeHead ++ " " ++ braces ["to.open();", chain outs, "to.close();"]]
  | _ => return []

/-! ## Files -/

/-- A header, and what others find in it. -/
structure Header where
  path : String
  /-- The headers that this one includes already. -/
  names : List String

def nameOf (f : File) : String := "_".intercalate f.path

def fileOf (own : Option String) (headers : List Header) (path : String) (about : Option String) (body : List Format) : String × String :=
  let isHeader := path.endsWith ".hpp"
  let code := "\n\n".intercalate (body.map (layout 110))
  let used := identifiers code
  let include_ (p : String) := s!"#include \"{p}\""
  let others := (headers.filter fun h => h.names.any used.contains).map fun h => include_ h.path
  let base := (if ["Place", "Writer"].any used.contains then ["place.hpp"] else []) ++ ["prelude.hpp"]
  let includes := match own with
    | some h => [include_ h] ++ (if others.isEmpty then [] else "" :: others)
    | none => others ++ base.map include_
  let about := match about with
    | some d => marked "// " d ++ "\n"
    | none => ""
  (path, about ++ (if isHeader then "#pragma once\n\n" else if about.isEmpty then "" else "\n") ++ "\n".intercalate includes ++
    "\n\nnamespace decorum::core {\n\n" ++ code ++ "\n\n}  // namespace decorum::core\n")

/-- The headers of all files, with the names of what's in them. `folder` is where the files of the tests are. -/
def headers (folder : String) : P (List Header) := do
  let program := (← read).program
  let exported := program.exported
  program.files.mapM fun f => do
    let names ← f.decls.filterMapM fun d => do
      if d.isType then return some (← typeName d.name)
      if exported.contains d.name then return some (← valueName d.name) else return none
    return { path := s!"{if f.isCore then "core" else folder}/{nameOf f}.hpp", names }

/-- The header and the source of a file. `more` goes to the end of both. -/
def filesOf (headers : List Header) (folder : String) (f : File) (more : List Format × List Format := ([], [])) : P (List (String × String)) := do
  let exported := (← read).program.exported
  let isPublic (d : Decl) : Bool := exported.contains d.name
  let path := s!"{folder}/{nameOf f}.hpp"
  -- A file only uses the ones before it. Without this, a field with the name of a function would count as well.
  let headers := headers.takeWhile (·.path != path)
  let types ← f.decls.flatMapM fun d => do
    if d.isType then typeDecl d else if isPublic d then return [← declared d] else return []
  let functions := f.decls.filter (!·.isType)
  -- Parts of a function that calls itself come before it.
  let early := functions.zipIdx.filter fun (d, i) => !isPublic d && (functions.take i).any (·.refs.contains d.name)
  let early ← early.mapM fun (d, _) => within d.name do return "static " ++ (← signature d) ++ ";"
  let code ← functions.mapM fun d => defined (isPublic d) d
  let about ← f.doc.mapM (docText ·)
  let header := fileOf none headers s!"{nameOf f}.hpp" about (types ++ more.1)
  let source := if early.isEmpty then code else lines early :: code
  if source.isEmpty && more.2.isEmpty then return [header]
  return [header, fileOf (some path) headers s!"{nameOf f}.cpp" none (source ++ more.2)]

/-- What declares the functions that read and write a type. -/
def codecDecl (d : Decl) : P (List Format) := do
  if d matches .alias .. then return []
  let (read, write) ← codecHeads d.name
  return [lines [text (read ++ ";"), text (write ++ ";")]]

def wireHeader : P Header := do
  let program := (← read).program
  let names ← ((← coreFiles).flatMap (·.decls)).flatMapM fun d => do
    if !d.isType || d matches .alias .. || !program.wire.contains d.name then return []
    let (r, w) ← codecs (.named d.name)
    return [r, w]
  return { path := "core/wire.hpp", names }

def print : P (List (String × String)) := do
  let files ← coreFiles
  let headers ← headers "cases"
  let codes ← files.flatMapM (filesOf headers "core")
  let wired ← wiredIn files
  return codes ++ [
    fileOf none headers "wire.hpp" (some aboutWire) (← wired.flatMapM codecDecl),
    fileOf (some "core/wire.hpp") headers "wire.cpp" none (← wired.flatMapM codec)]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let (own, theirs) := (← headers "cases").partition (·.path.startsWith "cases/")
  let headers := theirs ++ [← wireHeader] ++ own
  let files ← testFiles
  let codes ← files.flatMapM fun f => do
    let own ← wiredIn [f]
    filesOf headers "cases" f (← own.flatMapM codecDecl, ← own.flatMapM codec)
  let own ← (files.flatMap (·.decls)).flatMapM fun d => do
    if !d.isType || d matches .alias .. || !program.wire.contains d.name then return []
    let (r, w) ← codecs (.named d.name)
    return [r, w]
  let headers := headers.map fun h => if h.path.startsWith "cases/" then { h with names := h.names ++ own } else h
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let args ← ps.zipIdx.mapM fun ((_, t), i) => return text s!"at.item({i}, {(← codecs t).1})"
    let call := (callOf (← valueName n) (args.map fun (a : Format) => (a : Code))).text
    let at_ := if ps.isEmpty then "" else " at"
    return f!"\{{quote (program.recorded n)}, [](const Place&{at_}, Writer& to) \{ {(← codecs r).2}(to, {call}); }},"
  let types ← (← readable).mapM fun n => do
    let (r, w) ← codecs (.named n)
    return text s!"\{{quote (program.recorded n)}, [](const Place& at, Writer& to) \{ {w}(to, {r}(at)); }},"
  let table (name : String) (rows : List Format) : Format := f!"const std::map<std::string, Case>& {name}() " ++
    braces ["static const std::map<std::string, Case> it" ++ braces rows ++ ";", "return it;"]
  let head (path code : String) := (path, "#pragma once\n\n#include <functional>\n#include <map>\n#include <string>\n\n#include \"place.hpp\"\n\nnamespace decorum::core {\n\n" ++ code ++ "\n\n}  // namespace decorum::core\n")
  return codes ++ [
    head "calls.hpp" ("/// Reads what a function needs, or a value, and writes the result.\nusing Case = std::function<void(const Place& at, Writer& to)>;\n\n" ++
      "/// Every function that a recording can call. The place is the list of arguments.\nconst std::map<std::string, Case>& calls();\n\n" ++
      "/// Every type that a recording can read and write again.\nconst std::map<std::string, Case>& types();"),
    fileOf (some "cases/calls.hpp") headers "calls.cpp" none [table "calls" calls, table "types" types]]

end Cpp

def cpp : Language where
  name := "cpp"
  names := Cpp.names
  passes := [questions, loops, hoist { updates := true }, split 60, rename {}]
  core := "adapters/cpp/src/core"
  tests := "adapters/cpp/test/cases"
  print := Cpp.print
  printTests := Cpp.printTests

end Render
