import Render.Language

/-!
# TypeScript

Values are plain JSON data: a union has a `kind`, an enumeration is a text, and `null` is `none`. So a state can be stored and
compared without any conversion. `adapters/typescript/src/prelude.ts` has the operations that JavaScript doesn't have, and
`adapters/typescript/src/place.ts` reads JSON.
-/

namespace Render.TypeScript
open Lean (Name Format format)
open Std.Format

/-- The names of `prelude.ts`. -/
def prelude : List String :=
  ["charOf", "chars", "codeOf", "div", "filterMap", "findSome", "has", "includes", "lower", "mapSome", "mod", "same", "split", "takeWhile",
   "textByte", "textDrop", "textLength", "textPieces", "textQuote", "textSorted", "textTake", "textTokens", "times", "toList", "trim",
   "unreachable", "withDefaults", "zip"]

/-- The names of `place.ts`. -/
def place : List String := ["flag", "int", "list", "nat", "option", "pair", "text"]

def names : Names where
  type := String.join
  value := fun _ => camel
  field := id
  var := id
  ctor := fun _ c => c
  none_ := "null"
  reserved := prelude ++
    ["arguments", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do", "else",
     "enum", "eval", "export", "extends", "false", "finally", "for", "function", "if", "implements", "import", "in", "instanceof",
     "interface", "let", "new", "null", "package", "private", "protected", "public", "return", "static", "super", "switch", "this",
     "throw", "true", "try", "typeof", "undefined", "var", "void", "while", "with", "yield", "Array", "JSON", "Math", "Object", "String"]

partial def ty (t : Ty) (atom := false) : P String := do
  let paren (s : String) : String := if atom then s!"({s})" else s
  match t with
  | .bool => return "boolean"
  | .nat | .int => return "number"
  | .str => return "string"
  | .unit => return "undefined"
  | .list a => return paren s!"readonly {← ty a true}[]"
  | .opt a => return paren s!"{← ty a} | null"
  | .pair a b => return paren s!"readonly [{← ty a}, {← ty b}]"
  | .fn args r =>
    let args ← args.zipIdx.mapM fun (a, i) => return s!"a{i}: {← ty a}"
    return paren s!"({", ".intercalate args}) => {← ty r}"
  | .named n => typeName n

/-- Whether `===` compares values of this type like Lean does. -/
partial def isPrimitive (t : Ty) : P Bool := do
  match ← behind t with
  | .opt a => isPrimitive a
  | t => isPlain t

/-- Where TypeScript would take `"heard"` for any string, or `[a, b]` for a list, the type has to be written. -/
partial def widens (t : Ty) : P Bool := do
  match ← behind t with
  | .named _ | .pair .. => return true
  | .opt t | .list t => widens t
  | _ => return false

def templateText (s : String) : String :=
  (String.join (s.toList.map fun c =>
    if c == '`' then "\\`" else if c == '\\' then "\\\\" else if c == '\n' then "\\n" else if c == '\r' then "\\r"
    else if c == '\t' then "\\t" else c.toString)).replace "${" "\\${"

def brackets := delimited "[" "]" soft
/-- `{ a: 1, b: 2 }` -/
def object := delimited "{" "}" line

def prop (f : Field) (c : Code) : Format :=
  match c.text with
  | .text s => if s == f.name then s else f!"{f.name}: {s}"
  | _ => f!"{f.name}: {c.at 2}"

def props (fs : List (Field × Code)) : List Format := fs.map fun (f, c) => prop f c

def method (l : Code) (name : String) (es : List Code) : Code := { text := l.at 20 ++ "." ++ name ++ args (es.map (·.at 2)) }

def op (o : Op) (es : List Ex) (cs : List Code) : P Code := do
  let or_ (a b : Code) : Code := { text := group (a.at 6 ++ " ??" ++ line ++ b.at 6), prec := 3 }
  match o, cs with
  | .eq t, [a, b] => return if ← isPrimitive t then infix_ 9 "===" a b else callOf "same" cs
  | .ne t, [a, b] => return if ← isPrimitive t then infix_ 9 "!==" a b else prefix_ "!" (callOf "same" cs)
  -- JavaScript has a `-0` that isn't 0 everywhere, and these two would give it.
  | .intNeg, [a] => return infix_ 12 "-" "0" a
  | .mul, [a, b] => return if (← behind (← typeOf es[0]!)) == .int then callOf "times" cs else infix_ 13 "*" a b
  | .sub, [a, b] => return callOf "Math.max" ["0", infix_ 12 "-" a b]
  | .min, _ => return callOf "Math.min" cs
  | .max, _ => return callOf "Math.max" cs
  | .div, _ => return callOf "div" cs
  | .mod, _ => return callOf "mod" cs
  | .strAppend, _ =>
    let parts := (es.zip cs).map fun
      | (.lit (.str s), _) => text (templateText s)
      -- A line break in the middle of a text is hard to read.
      | (_, c) => if !c.text.isTall && c.text.width < 60 then text s!"$\{{c.text.pretty 100000}}" else f!"$\{{c.text}}"
    return (("`" : Format) ++ parts.foldl (· ++ ·) nil ++ "`" : Format)
  | .strIsEmpty, [a] => return infix_ 9 "===" a "\"\""
  | .strJoin, [l, s] => return method l "join" [s]
  | .strSplit, _ => return callOf "split" cs
  | .strContains, _ => return callOf "has" cs
  | .strLower, _ => return callOf "lower" cs
  | .strTrim, _ => return callOf "trim" cs
  | .strChars, _ => return callOf "chars" cs
  | .strCode, _ => return callOf "codeOf" cs
  | .strOfCode, _ => return callOf "charOf" cs
  | .strLength, _ => return callOf "textLength" cs
  | .strTake, _ => return callOf "textTake" cs
  | .strDrop, _ => return callOf "textDrop" cs
  | .strPieces, _ => return callOf "textPieces" cs
  | .strTokens, _ => return callOf "textTokens" cs
  | .strQuote, _ => return callOf "textQuote" cs
  | .strByte, _ => return callOf "textByte" cs
  | .strSorted, _ => return callOf "textSorted" cs
  | .strOfNat, _ | .strOfInt, _ => return callOf "String" cs
  | .listIsEmpty, [a] => return infix_ 9 "===" f!"{a.at 20}.length" "0"
  | .listLength, [a] => return f!"{a.at 20}.length"
  | .listMap, [l, f] => return method l "map" [f]
  | .listFilter, [l, f] => return method l "filter" [f]
  | .listFilterMap, _ => return callOf "filterMap" cs
  | .listFlatMap, [l, f] => return method l "flatMap" [f]
  | .listAny, [l, f] => return method l "some" [f]
  | .listAll, [l, f] => return method l "every" [f]
  | .listFind, [l, f] => return or_ (method l "find" [f]) "null"
  | .listFindSome, _ => return callOf "findSome" cs
  | .listTakeWhile, _ => return callOf "takeWhile" cs
  | .listZip, _ => return callOf "zip" cs
  | .listContains t, [l, a] => return if ← isPrimitive t then method l "includes" [a] else callOf "includes" cs
  | .listFoldl, [l, f, z] => return method l s!"reduce<{← ty (← typeOf es[2]!)}>" [f, z]
  | .listReverse, [l] => return method l "toReversed" []
  | .listHead, [l] => return or_ f!"{l.at 20}[0]" "null"
  | .listLast, [l] => return or_ (method l "at" ["-1"]) "null"
  | .listTake, [l, n] => return method l "slice" ["0", n]
  | .listDrop, [l, n] => return method l "slice" [n]
  | .listFirst, [l] => return f!"{l.at 20}[0]!"
  | .listRest, [l] => return method l "slice" ["1"]
  | .optIsSome, [a] => return infix_ 9 "!==" a "null"
  | .optIsNone, [a] => return infix_ 9 "===" a "null"
  | .optGet, [a] =>
    -- TypeScript follows a comparison with `null` through names and fields.
    let rec path : Ex → Bool
      | .var _ => true
      | .field a _ | .part a _ _ _ | .op .optGet [a] => path a
      | _ => false
    return if path es.head! || es.head! matches .op .listFirst _ then a else f!"{a.at 20}!"
  | .optGetD, [a, b] | .optOr, [a, b] => return or_ a b
  | .optMap, _ | .optBind, _ => return callOf "mapSome" cs
  | .optToList, _ => return callOf "toList" cs
  | .fst, [a] => return f!"{a.at 20}[0]"
  | .snd, [a] => return f!"{a.at 20}[1]"
  | o, cs => match commonOp o cs with
    | some c => return c
    | none => fail s!"the operation {o.name}"

def literal : Ex → Bool
  | .ctor .. | .list .. | .none _ | .some _ | .ite .. | .record .. | .update .. | .pair .. | .cons .. | .lam .. => true
  | .op .listAppend _ => true
  | _ => false

/-- `const { a, b: c } = x;` -/
def takeApart (on : Code) (vars : List (Field × String)) : List Format :=
  match vars with
  | [] => []
  | [(f, v)] => [f!"const {v} = {on.at 20}.{f.name};"]
  | _ => [f!"const \{ {", ".intercalate (vars.map fun (f, v) => if f.name == v then v else s!"{f.name}: {v}")} } = {on.text};"]

/-- A single `return` needs no braces. -/
def short (head : Format) (body : List Format) : Format :=
  match body with
  | [one] => if (one.pretty 1000).startsWith "return " then group (head ++ nest 2 (line ++ one)) else head ++ " " ++ block body
  | _ => head ++ " " ++ block body

def dialect : Dialect where
  ty := ty
  lengths := true
  textTakesNumbers := true
  unit := "undefined"
  none_ := fun _ => return "null"
  some_ := fun _ a => return a
  list := fun _ es => return brackets (es.map (·.at 2))
  append := fun item parts => do
    let items ← parts.flatMapM fun
      | .items es => return es.map (·.at 2)
      -- TypeScript doesn't know what the items of a conditional have to be.
      | .all l (.ite ..) => do
        let list ← ty (.list item)
        return [if ← widens item then f!"...({l.text}) satisfies {list}" else f!"...{l.at 2}"]
      | .all l _ => return [f!"...{l.at 2}"]
    return brackets items
  pair := fun _ _ a b => return brackets [a.at 2, b.at 2]
  record := fun _ fs => return object (props fs)
  update := fun _ b fs => return object (f!"...{b.at 2}" :: props fs)
  ctor := fun _ c fs => return object (f!"kind: {quote c}" :: props fs)
  enumerator := fun _ c => return quote c
  field := fun a f => return f!"{a.at 20}.{f}"
  isCtor := fun a _ c => return infix_ 9 "===" f!"{a.at 20}.kind" (quote c)
  part := fun a _ _ f => return f!"{a.at 20}.{f}"
  lam := fun ps one body r => do
    let ret ← if ← widens r then pure s!": {← ty r}" else pure ""
    let head := f!"({", ".intercalate (ps.map (·.1))}){ret} => "
    let body := match one with
      | none => block body
      | some c => if (c.text.pretty 1000).startsWith "{" then "(" ++ c.text ++ ")" else if c.prec < 2 then c.at 2 else whole c
    return { text := head ++ body, prec := 2 }
  op := op
  let_ := fun n t e v => do
    let type ← if literal e then pure s!": {← ty t}" else pure ""
    return f!"const {n}{type} = {whole v};"
  declare := fun n t => return f!"let {n}: {← ty t};"
  if_ := fun c yes no => match no with
    | .nothing => short f!"if ({whole c})" yes
    | .block body => f!"if ({whole c}) {block yes} else {block body}"
    | .if_ next => f!"if ({whole c}) {block yes} else {next}"
  switch := fun on t arms other returns => do
    let on' := if ← isEnum t then on.text else f!"{on.at 20}.kind"
    let arm (head : Format) (body : List Format) : Format :=
      short head (if returns then body else body ++ [text "break;"])
    let arms := (mergeArms (arms.map fun (c, vars, body) => (c, vars.isEmpty, arm nil (takeApart on vars ++ body)))).map fun (cs, body) =>
      lines (cs.map fun c => f!"case {quote c}:") ++ body
    let other := other.toList.map (arm "default:")
    return [f!"switch ({on'}) " ++ "{" ++ nest 2 (hard ++ lines (arms ++ other)) ++ hard ++ "}"]
  unreachable := "return unreachable();"
  destructure := some fun on vars => return takeApart on vars

/-! ## Declarations -/

def doc (d : Option String) (params : List String := []) (what : Format) : P Format := do
  let d ← d.mapM (docText · params)
  return commented (fun l => s!"/** {l} */") "/**" " * " " */" d what

/-- `makeX`, which fills in the defaults of Lean. -/
def maker (n : Name) (fs : List Field) : P (Option Format) := do
  let own := fs.filter (·.default.isSome)
  if own.isEmpty then return none
  let t ← typeName n
  let keys := " | ".intercalate (own.map fun f => quote f.name)
  let defaults ← own.mapM fun f => return prop f (← dialect.ex f.default.get!)
  return some (← doc (some s!"Builds {t}, with the defaults of the core for the fields that are left out.") []
    (group (f!"export function make{t}" ++ args [f!"init: Init<{t}, {keys}>"] ++ f!": {t} ") ++
      block [group (f!"return withDefaults<{t}, {keys}>(" ++ object defaults ++ ", init);")]))

def decl (exported : Lean.NameSet) (d : Decl) : P (List Format) := within d.name do
  let export_ (n : Name) := if exported.contains n then "export " else ""
  let fields (fs : List Field) : P (List Format) := fs.mapM fun f => do
    doc f.doc [] f!"readonly {f.name}: {← ty f.type};"
  match d with
  | .alias n c t => return [← doc c [] f!"export type {← typeName n} = {← ty t};"]
  | .enum n c cs =>
    if cs.all (·.doc.isNone) then
      return [← doc c [] f!"export type {← typeName n} = {" | ".intercalate (cs.map (quote ·.name))};"]
    let cases ← cs.mapM fun c => doc c.doc [] f!"| {quote c.name}"
    return [← doc c [] (f!"export type {← typeName n} =" ++ nest 2 (hard ++ lines cases) ++ ";")]
  | .record n c fs =>
    let body := f!"export interface {← typeName n} \{" ++ nest 2 (hard ++ lines (← fields fs)) ++ hard ++ "}"
    return (← doc c (fs.map (·.name)) body) :: (← maker n fs).toList
  | .union n c cs =>
    let cases ← cs.mapM fun c => do
      let fs ← c.fields.mapM fun f => return f!"readonly {f.name}: {← ty f.type}"
      doc c.doc (c.fields.map (·.name)) ("| { " ++ joinSep (f!"readonly kind: {quote c.name}" :: fs) "; " ++ " }")
    return [← doc c [] (f!"export type {← typeName n} =" ++ nest 2 (hard ++ lines cases) ++ ";")]
  | .const n c t e =>
    let head := f!"{export_ n}const {← valueName n}: {← ty t} = "
    let body ← dialect.body e
    if e.isStatement then return [← doc c [] (head ++ "(() => " ++ block body ++ ")();")]
    return [← doc c [] (head ++ (← dialect.ex e).text ++ ";")]
  | .func n c ps r e =>
    let (types, body) ← withVars ps do
      return (← ps.mapM fun (x, t) => return f!"{← varName x}: {← ty t}", ← dialect.body e)
    let name ← valueName n
    let braces := "{" ++ nest 2 (hard ++ lines body) ++ hard ++ "}"
    return [← doc c (ps.map (·.1)) (group (f!"{export_ n}function {name}" ++ args types ++ f!": {← ty r} ") ++ braces)]

/-! ## JSON -/

/-- The function that reads a type. -/
partial def reader (t : Ty) : P String := do
  match ← behind t with
  | .bool => return "flag"
  | .nat => return "nat"
  | .int => return "int"
  | .str => return "text"
  | .list a => return s!"list({← reader a})"
  | .opt a => return s!"option({← reader a})"
  | .pair a b => return s!"pair({← reader a}, {← reader b})"
  | .named n => return s!"read{← typeName n}"
  | .unit | .fn .. => fail "a type that JSON doesn't have"

/-- The value as plain JSON. Almost all values are that already. -/
partial def writer (t : Ty) (v : String) : P String := do
  if !(← holdsJson t) then return v
  match ← behind t with
  | .list a => return s!"{v}.map((x) => {← writer a "x"})"
  | .opt a => return s!"mapSome({v}, (x) => {← writer a "x"})"
  | .pair a b => return s!"[{← writer a s!"{v}[0]"}, {← writer b s!"{v}[1]"}]"
  | .named n => return s!"write{← typeName n}({v})"
  | _ => return v

/-- The type that is JSON itself. -/
def json (t : String) : P (List Format) := do
  let (field, number) ← jsonShape
  let made (c value : String) : Format := f!"return \{ kind: {quote c}, {field c}: {value} };"
  let entry := field "obj"
  return [
    f!"export function read{t}({"{ value }"}: Place): {t} " ++ block [
      f!"const inside = (value: unknown): {t} => read{t}(new Place(value, \"\"));",
      "if (value === null) return { kind: \"null\" };",
      "if (typeof value === \"boolean\") " ++ made "bool" "value",
      f!"if (typeof value === \"number\") " ++ made "num" s!"{← valueName number}(String(value))",
      "if (typeof value === \"string\") " ++ made "str" "value.toWellFormed()",
      "if (Array.isArray(value)) " ++ made "list" "value.map(inside)",
      made "obj" "Object.entries(value as object).map(([name, value]) => [name.toWellFormed(), inside(value)] as const)"],
    f!"export function write{t}(value: {t}): unknown " ++ block ["switch (value.kind) {" ++ nest 2 (hard ++ lines [
      "case \"null\": return null;",
      f!"case \"num\": return Number(value.{field "num"});",
      f!"case \"list\": return value.{field "list"}.map(write{t});",
      f!"case \"obj\": return Object.fromEntries(value.{entry}.map(([name, value]) => [name, write{t}(value)]));",
      f!"case \"bool\": return value.{field "bool"};",
      f!"case \"str\": return value.{field "str"};"]) ++ hard ++ "}"]]

def codec (d : Decl) : P (List Format) := within d.name do
  let field (f : Field) : P Format := do
    return f!"{f.name}: at.{if f.default.isSome then "maybe" else "field"}({quote f.name}, {← reader f.type})"
  let known (fs : List Field) := args (fs.map fun f => text (quote f.name))
  let write (body : Format) : P (List Format) := do
    if !(← holdsJson (.named d.name)) then return []
    let t ← typeName d.name
    return [f!"export function write{t}(value: {t}): unknown " ++ block [body]]
  let changed (fs : List Field) : P (List Format) := fs.filterMapM fun f => do
    if ← holdsJson f.type then return some f!"{f.name}: {← writer f.type s!"value.{f.name}"}" else return none
  match d with
  | .record n _ fs =>
    let t ← typeName n
    let values := object (← fs.mapM field)
    -- The defaults come from `makeX`. That way, a recording that leaves out a field checks them.
    let values := if fs.any (·.default.isSome) then f!"make{t}(" ++ values ++ ")" else values
    return [f!"export function read{t}(at: Place): {t} " ++ block [f!"at.only" ++ known fs ++ ";", group ("return " ++ values ++ ";")]] ++
      (← write (group ("return " ++ object ("...value" :: (← changed fs)) ++ ";")))
  | .enum n _ cs =>
    let t ← typeName n
    return [f!"export function read{t}(at: Place): {t} " ++ block [group ("return at.oneOf" ++ known (cs.map fun c => { name := c.name, type := .str }) ++ ";")]]
  | .union n _ cs =>
    let t ← typeName n
    if ← isJson n then return ← json t
    let arms ← cs.mapM fun c => do
      let only := args (("\"kind\"" : Format) :: c.fields.map fun f => text (quote f.name))
      return f!"case {quote c.name}: " ++ block ["at.only" ++ only ++ ";", group ("return " ++ object ("kind" :: (← c.fields.mapM field)) ++ ";")]
    let writes ← cs.filterMapM fun c => do
      let fs ← changed c.fields
      return if fs.isEmpty then none else some (f!"case {quote c.name}: " ++ block [group ("return " ++ object ("...value" :: fs) ++ ";")])
    return [f!"export function read{t}(at: Place): {t} " ++ "{" ++ nest 2 (hard ++ lines [
      group ("const kind = at.field(\"kind\", (at) => at.oneOf" ++ known (cs.map fun c => { name := c.name, type := .str }) ++ ");"),
      "switch (kind) {" ++ nest 2 (hard ++ lines arms) ++ hard ++ "}"]) ++ hard ++ "}"] ++
      (← write ("switch (value.kind) {" ++ nest 2 (hard ++ lines (writes ++ [text "default: return value;"])) ++ hard ++ "}"))
  | _ => return []

/-! ## Files -/

/-- The names that each file has for the others. -/
def owners (files : List File) : P (List (String × List String)) := files.mapM fun f => do
  let names ← f.decls.flatMapM fun d => within d.name do
    if !d.isType then return [← valueName d.name]
    let t ← typeName d.name
    let maker := match d with
      | .record _ _ fs => if fs.any (·.default.isSome) then [s!"make{t}"] else []
      | _ => []
    return t :: maker
  return ("/".intercalate f.path, names)

/-- A file with its imports. `src` leads from the folder of all these files to the one of `prelude.ts`. `refs` are the functions of the core that it uses, if that's
known, and otherwise all names count. -/
def fileOf (src : String) (from_ : List (String × List String)) (self : String) (doc : Option String) (body : List Format)
    (refs : Option (List String) := none) : String :=
  let code := "\n\n".intercalate (body.map (layout 110))
  let seen := identifiers code
  let isType (n : String) : Bool := (n.toList.head?.map (·.isUpper)).getD false
  let import_ (path : String) (used : List String) : List String :=
    let (types, values) := used.partition fun n => isType n && (code.splitOn s!"new {n}(").length == 1
    (if values.isEmpty then [] else [s!"import \{ {", ".intercalate values} } from \"{path}\";"]) ++
    (if types.isEmpty then [] else [s!"import type \{ {", ".intercalate types} } from \"{path}\";"])
  let called (n : String) : Bool := seen.contains n && ["(", "<"].any fun c => (code.splitOn (n ++ c)).length > 1
  let up := String.join ((self.splitOn "/").drop 1 |>.map fun _ => "../")
  let imports := import_ s!"{up}{src}place.ts" (if seen.contains "Place" then ("Place" :: place).filter seen.contains else []) ++
    import_ s!"{up}{src}prelude.ts" ((prelude.filter called) ++ ["Init"].filter seen.contains) ++
    (from_.filter (·.1 != self)).flatMap fun (path, names) =>
      import_ s!"{if up == "" && !path.startsWith "." then "./" else up}{path}.ts" (names.filter fun n =>
        if isType n then seen.contains n else (refs.map (·.contains n)).getD (seen.contains n))
  let doc := match doc with
    | some d => "/*\n" ++ marked " * " d ++ "\n */\n\n"
    | none => ""
  doc ++ (if imports.isEmpty then "" else "\n".intercalate imports ++ "\n\n") ++ code ++ "\n"

def print : P (List (String × String)) := do
  let program := (← read).program
  let files ← coreFiles
  let from_ ← owners files
  let exported := program.exported
  let codes ← files.mapM fun f => do
    let self := "/".intercalate f.path
    return (self ++ ".ts", fileOf "../" from_ self (← f.doc.mapM (docText ·)) (← f.decls.flatMapM (decl exported))
      (← (f.decls.flatMap (·.refs)).mapM valueName))
  let wired ← wiredIn files
  let wire := fileOf "../" from_ "wire" (some aboutWire)
    (← wired.flatMapM codec)
  -- What an adapter can use: all types, and the entry points.
  let index ← (files.zip from_).flatMapM fun (f, (path, names)) => do
    let entries ← (f.decls.filter fun d => program.entries.contains d.name).mapM fun d => valueName d.name
    let types := names.filter fun n => (n.toList.head?.map (·.isUpper)).getD false
    let makers := names.filter (·.startsWith "make") |>.filter fun n => types.contains (n.drop 4).toString
    return (if types.isEmpty then [] else [s!"export type \{ {", ".intercalate types} } from \"./{path}.ts\";"]) ++
      (if (makers ++ entries).isEmpty then [] else [s!"export \{ {", ".intercalate (makers ++ entries)} } from \"./{path}.ts\";"])
  return codes ++ [("wire.ts", wire), ("index.ts", "\n".intercalate (index ++ ["export * from \"./wire.ts\";"]) ++ "\n")]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let files ← testFiles
  let from_ ← owners files
  let codecs ← ((← coreFiles).flatMap (·.decls)).flatMapM fun d => do
    let t ← typeName d.name
    return if d.isType then [s!"read{t}", s!"write{t}"] else []
  let all := from_ ++ [("../../src/core/index", (← owners (← coreFiles)).flatMap (·.2) ++ codecs)]
  let codes ← files.mapM fun f => do
    let self := "/".intercalate f.path
    let own ← (← wiredIn [f]).flatMapM codec
    let seen := identifiers (String.join (own.map (layout 110)))
    return (self ++ ".ts", fileOf "../../src/" all self (← f.doc.mapM (docText ·)) ((← f.decls.flatMapM (decl program.exported)) ++ own)
      ((← (f.decls.flatMap (·.refs)).mapM valueName) ++ codecs.filter seen.contains))
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let args ← ps.zipIdx.mapM fun ((_, t), i) => return s!"at.item({i}, {← reader t})"
    let name ← valueName n
    let call := if ps.isEmpty then name else s!"{name}({", ".intercalate args})"
    return text s!"{quote (program.recorded n)}: (at) => {← writer r call},"
  let types ← (← readable).mapM fun n => do
    let t ← typeName n
    return text (if ← holdsJson (.named n) then s!"{quote (program.recorded n)}: (at) => write{t}(read{t}(at)),"
      else s!"{quote (program.recorded n)}: read{t},")
  let table (doc name : String) (rows : List Format) : Format :=
    lines [text s!"/** {doc} */", s!"export const {name}: Record<string, (at: Place) => unknown> = \{" ++ nest 2 (hard ++ lines rows) ++ hard ++ "};"]
  let own ← files.flatMapM fun f => do
    let names ← (f.decls.filter fun d => d.isType).flatMapM fun d => return [s!"read{← typeName d.name}", s!"write{← typeName d.name}"]
    return [("/".intercalate f.path, names)]
  let callsFile := fileOf "../../src/" (all.map fun (p, ns) => (p, ns ++ ((own.lookup p).getD []))) "calls" none [
    table "Every function that a recording can call. The place is the list of arguments." "calls" calls,
    table "Every type that a recording can read, and write again." "types" types]
  return codes ++ [("calls.ts", callsFile)]

end TypeScript

def typescript : Language where
  name := "typescript"
  names := TypeScript.names
  passes := [questions, loops, hoist {}, fun _ => narrow, rename {}, pin]
  core := "adapters/typescript/src/core"
  tests := "adapters/typescript/test/core"
  print := TypeScript.print
  printTests := TypeScript.printTests

end Render
