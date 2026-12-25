import Render.Language

/-!
# Java

Structures are records, a union is a sealed interface with one record for each constructor, and `null` is `none`. Each Lean file is one class
with its types and functions inside. `adapters/java/src/main/java/com/decorumhq/decorum/internal` has the operations that Java doesn't have, and
reads and writes JSON.

A number is a `long`, but inside of a list, an option or a pair it's an object. Java compares objects with `==` by their address, so
`equal` only uses it if one side is a `long` for sure.
-/

namespace Render.Java
open Lean (Name NameSet Format format)
open Std.Format

/-! ## Names -/

/-- Types that the code uses itself, and those of `java.lang`, which would mean two things then. -/
def taken : List String :=
  ["Arrays", "BiConsumer", "BiFunction", "Builder", "Collections", "Function", "Json", "List", "Objects", "Pair", "Place", "Prelude", "Wire",
   "Writer",
   "Boolean", "Byte", "Character", "Class", "Comparable", "Double", "Enum", "Error", "Exception", "Float", "Integer", "Iterable", "Long", "Math",
   "Module", "Number", "Object", "Override", "Package", "Process", "Record", "Runnable", "Runtime", "Short", "String", "System", "Thread",
   "Throwable", "Void"]

def keywords : List String :=
  ["abstract", "assert", "boolean", "break", "byte", "case", "catch", "char", "class", "const", "continue", "default", "do", "double", "else",
   "enum", "extends", "false", "final", "finally", "float", "for", "goto", "if", "implements", "import", "instanceof", "int", "interface", "long",
   "native", "new", "null", "package", "private", "protected", "public", "record", "return", "short", "static", "strictfp", "super", "switch",
   "synchronized", "this", "throw", "throws", "transient", "true", "try", "var", "void", "volatile", "while", "yield",
   -- Methods that every object has. A record can't have a component with such a name.
   "clone", "equals", "finalize", "getClass", "hashCode", "notify", "notifyAll", "toString", "wait",
   -- Nor one that the builders need.
   "build", "builder", "from", "toBuilder"]

def type (parts : List String) : String := avoid taken (pascal parts)

def names : Names where
  type := Java.type
  value := fun _ parts => camel parts
  field := fun f => avoid keywords (camel [f])
  var := fun v => camel [v]
  -- A type can't have one inside with the same name.
  ctor := fun type c => s!"{Java.type type}.{avoid [Java.type type] (pascal [c])}"
  enumerator := fun type c => s!"{Java.type type}.{(snake [c]).toUpper}"
  none_ := "null"
  -- The rest is used by the generated code.
  reserved := keywords ++ ["at", "it", "it2", "it3", "it4", "to"]

/-- `Is` for `Test.Is`. -/
def short (name : String) : String := (name.splitOn ".").getLastD ""

/-- Constants are written like in Java, `VALUE_UNSEEN` for `valueUnseen`. -/
def upper (name : String) : String := (snake [name]).toUpper

/-- `Agent.lean` becomes `AgentCore`, because there can be a type `Agent` inside. -/
def classOf (f : File) : String := pascal f.path ++ "Core"

/-- The class that a type or a function is in. -/
def home (n : Name) : P String := do
  let some f := (← read).program.files.find? (·.decls.any (·.name == n)) | fail s!"{n} isn't in any file"
  return classOf f

/-! ## Types -/

mutual

/-- `hidden` are the names that mean something else at this place. -/
partial def ty (t : Ty) (hidden : List String := []) : P String := do
  match ← behind t with
  | .bool => return "boolean"
  | .nat | .int => return "long"
  | t => boxed t hidden

/-- As an object: inside of another type, or where it can be `null`. -/
partial def boxed (t : Ty) (hidden : List String := []) : P String := do
  let known (package name : String) : String := if hidden.contains name then s!"{package}.{name}" else name
  match ← behind t with
  | .bool => return known "java.lang" "Boolean"
  | .nat | .int => return known "java.lang" "Long"
  | .str => return known "java.lang" "String"
  | .unit => return known "java.lang" "Void"
  | .list a => return s!"{known "java.util" "List"}<{← boxed a hidden}>"
  | .opt a => boxed a hidden
  | .pair a b => return s!"{known "com.decorumhq.decorum.internal" "Pair"}<{← boxed a hidden}, {← boxed b hidden}>"
  | .fn [a] r => return s!"{known "java.util.function" "Function"}<{← boxed a hidden}, {← boxed r hidden}>"
  | .fn [a, b] r => return s!"{known "java.util.function" "BiFunction"}<{← boxed a hidden}, {← boxed b hidden}, {← boxed r hidden}>"
  | .fn .. => fail "a function with more than two arguments as a value"
  | .named n => return known (← home n) (← typeName n)

end

/-- Whether it's a `long` or a `boolean` for sure. An item of a list, an option, and a parameter of a function that is a value are objects. -/
partial def isPrimitive : Ex → Bool
  | .lit _ | .field .. | .part .. | .call .. | .ref _ | .isCtor .. => true
  | .op .natToInt [a] => isPrimitive a
  | .op o _ => !(o matches .optGet | .optGetD | .listFirst | .listFoldl | .fst | .snd)
  | _ => false

def equal (t : Ty) (es : List Ex) (a b : Code) (no : Bool := false) : P Code := do
  let sign := infix_ 9 (if no then "!=" else "==") a b
  let call (c : Code) : Code := if no then prefix_ "!" c else c
  let objects := call (callOf "Objects.equals" [a, b])
  match ← behind t with
  | .bool | .nat | .int => return if es.any isPrimitive then sign else objects
  | .opt _ => return objects
  | .named n => if ← isEnum n then return sign
  | _ => pure ()
  return call { text := a.at 20 ++ ".equals" ++ args [b.text] }

/-! ## Expressions and statements -/

/-- Whether Java would find out a more special type for a value: the record of a constructor, or `Object` for an empty list. -/
def misleads (t : Ty) : P Bool := do
  match ← behind t with
  | .opt _ => return true
  | .named n => isUnion n
  | _ => return false

/-- `start.a(x).b(y)`, with each call on a line of its own if there are many or if they don't fit. -/
def chain (start : Format) (calls : List Format) : Format :=
  let break_ := if calls.length > 4 then hard else soft
  group (start ++ nest 4 (calls.foldl (fun all c => all ++ break_ ++ c) nil))

def sets (fs : List (Field × Code)) : List Format := fs.map fun (f, c) => f!".{names.field f.name}" ++ args [c.text]

def op (o : Op) (es : List Ex) (cs : List Code) : P Code := do
  let prelude (f : String) : Code := callOf s!"Prelude.{f}" cs
  match o, cs with
  | .eq t, [a, b] => equal t es a b
  | .ne t, [a, b] => equal t es a b (no := true)
  | .sub, [a, b] => return callOf "Math.max" ["0", infix_ 12 "-" a b]
  | .min, _ => return callOf "Math.min" cs
  | .max, _ => return callOf "Math.max" cs
  | .div, _ => return prelude "div"
  | .mod, _ => return prelude "mod"
  | .strAppend, a :: rest => return rest.foldl (infix_ 12 "+") a
  | .strIsEmpty, [a] | .listIsEmpty, [a] => return f!"{a.at 20}.isEmpty()"
  | .strJoin, [l, mark] => return callOf "String.join" [mark, l]
  | .strSplit, _ => return prelude "split"
  | .strContains, _ => return prelude "has"
  | .strLower, _ => return prelude "lower"
  | .strTrim, _ => return prelude "trim"
  | .strChars, _ => return prelude "chars"
  | .strCode, _ => return prelude "codeOf"
  | .strOfCode, _ => return prelude "charOf"
  | .strLength, _ => return prelude "length"
  | .strTake, _ => return prelude "takeText"
  | .strDrop, _ => return prelude "dropText"
  | .strPieces, _ => return prelude "pieces"
  | .strTokens, _ => return prelude "tokens"
  | .strQuote, _ => return prelude "quote"
  | .strByte, _ => return prelude "byteAt"
  | .strSorted, _ => return prelude "sorted"
  | .strOfNat, _ | .strOfInt, _ => return callOf "Long.toString" cs
  | .listLength, _ => return prelude "size"
  | .listMap, _ => return prelude "map"
  | .listFilter, _ => return prelude "filter"
  | .listFilterMap, _ => return prelude "filterMap"
  | .listFlatMap, _ => return prelude "flatMap"
  | .listAny, _ => return prelude "any"
  | .listAll, _ => return prelude "all"
  | .listFind, _ => return prelude "find"
  | .listFindSome, _ => return prelude "findSome"
  | .listTakeWhile, _ => return prelude "takeWhile"
  | .listZip, _ => return prelude "zip"
  -- A list from `List.of` refuses to look for `null`.
  | .listContains t, [l, a] => return if (← behind t) matches .opt _ then prelude "contains" else f!"{l.at 20}.contains({a.text})"
  | .listFoldl, _ =>
    let [l, _, z] := es | fail "a fold with other arguments"
    let t ← typeOf z
    let .list item ← behind (← typeOf l) | fail "a fold over something that isn't a list"
    let types ← if ← misleads t then pure s!"<{← boxed item}, {← boxed t}>" else pure ""
    return callOf s!"Prelude.{types}fold" cs
  | .listReverse, _ => return prelude "reverse"
  | .listHead, _ => return prelude "first"
  | .listLast, _ => return prelude "last"
  | .listTake, _ => return prelude "take"
  | .listDrop, _ => return prelude "drop"
  | .listFirst, [l] => return f!"{l.at 20}.getFirst()"
  | .listRest, [l] => return callOf "Prelude.drop" [l, "1"]
  | .optIsSome, [a] => return infix_ 9 "!=" a "null"
  | .optIsNone, [a] => return infix_ 9 "==" a "null"
  | .optGet, [a] => return a
  | .optGetD, [a, b] | .optOr, [a, b] =>
    if (es[1]?.map (·.cheap)).getD false then return prelude "or"
    return callOf "Prelude.orGet" [a, f!"() -> {b.text}"]
  | .optMap, _ | .optBind, _ => return prelude "mapSome"
  | .optToList, _ => return prelude "listOf"
  | .fst, [a] => return f!"{a.at 20}.first()"
  | .snd, [a] => return f!"{a.at 20}.second()"
  | o, cs => match commonOp o cs with
    | some c => return c
    | none => fail s!"the operation {o.name}"

/-- `List.of` refuses `null`, which is an item if the items are options. -/
def list (t : Ty) (es : List Code) : P Code := do
  if (← behind t) matches .opt _ then
    let t ← boxed t
    return callOf (if es.length == 1 then s!"Collections.<{t}>singletonList" else s!"Arrays.<{t}>asList") es
  let type ← if es.isEmpty || (← misleads t) then pure s!"<{← boxed t}>" else pure ""
  return callOf s!"List.{type}of" es

/-- A name for the value in a `case` that the statements in it don't use. -/
def free (body : Format) : String :=
  let used := identifiers (body.pretty 110)
  (["it", "it2", "it3"].find? (!used.contains ·)).getD "it4"

def switch (on : Code) (n : Name) (arms : List (String × List (Field × String) × List Format)) (other : Option (List Format)) :
    P (List Format) := do
  let isEnum ← isEnum n
  let cases ← arms.mapM fun (c, vars, body) => do
    let name ← ctorName n c
    if isEnum then return (short name, true, braces body)
    let it := free (lines body)
    let binds ← vars.mapM fun (f, v) => return f!"{← ty f.type} {v} = {it}.{names.field f.name}();"
    return (s!"{name} {it}", false, braces (binds ++ body))
  let own := (mergeArms cases).map fun (names, body) => f!"case {", ".intercalate names} -> " ++ body
  -- Java only checks for interfaces that there's a case for everything.
  let last := match other with
    | some body => ["default -> " ++ braces body]
    | none => if isEnum then ["default -> throw Prelude.unreachable();"] else []
  return [f!"switch ({on.text}) " ++ braces (own ++ last)]

def dialect : Dialect where
  ty := ty
  number := fun n => s!"{n}L"
  unit := "null"
  none_ := fun _ => return "null"
  -- In `c ? x : 1`, Java takes the number out of `x`, and that fails for `null`.
  some_ := fun t a => do
    match ← behind t with
    | .nat | .int => return callOf "Long.valueOf" [a]
    | .bool => return callOf "Boolean.valueOf" [a]
    | _ => return a
  list := list
  append := fun t parts => return callOf "Prelude.append" (← parts.mapM fun
    | .items es => list t es
    | .all l _ => return l)
  pair := fun a b x y => return callOf s!"new Pair<{← boxed a}, {← boxed b}>" [x, y]
  defaults := true
  -- With all fields it's a constructor. Otherwise it's a builder, which only names the ones that aren't as usual.
  record := fun n fs => do
    if fs.length == (← fieldsOf n).length then return callOf s!"new {← typeName n}" (fs.map (·.2))
    let (needed, others) := fs.partition fun (f, _) => f.default.isNone
    return (chain (callOf s!"{← typeName n}.builder" (needed.map (·.2))).text (sets others ++ [text ".build()"]) : Format)
  update := fun _ b fs => return (chain (b.at 20 ++ ".toBuilder()") (sets fs ++ [text ".build()"]) : Format)
  ctor := fun n c fs => return callOf s!"new {← ctorName n c}" (fs.map (·.2))
  enumerator := fun n c => return ← ctorName n c
  field := fun a f => return f!"{a.at 20}.{names.field f}()"
  isCtor := fun a n c => return { text := f!"{a.at 11} instanceof {← ctorName n c}", prec := 10 }
  part := fun a n c f => return f!"(({← ctorName n c}) {a.at 15}).{names.field f}()"
  const := fun n => upper n
  function := fun n name => return s!"{← home n}::{name}"
  lam := fun ps one body _ => do
    let xs := ps.map fun (x, _) => x
    let head := if xs.length == 1 then xs.headD "" else s!"({", ".intercalate xs})"
    return { text := f!"{head} -> " ++ (match one with | some e => whole e | none => braces body), prec := 1 }
  apply := fun f es => return { text := f.at 20 ++ ".apply" ++ args (es.map (·.text)) }
  op := op
  let_ := fun n t _ v => return f!"{← ty t} {n} = {whole v};"
  declare := fun n t => return f!"{← ty t} {n};"
  switch := fun on n arms other _ => switch on n arms other
  unreachable := "throw Prelude.unreachable();"

/-! ## Declarations -/

/-- The text of a comment for Javadoc, where some characters mean something else. -/
def javadoc (s : String) : String :=
  let escaped (s : String) : String :=
    [("&", "&amp;"), ("<", "&lt;"), (">", "&gt;"), ("@", "&#64;"), ("*/", "*&#47;"), ("\\", "&#92;")].foldl (fun s (a, b) => s.replace a b) s
  let pieces := s.splitOn "`"
  if pieces.length % 2 == 0 then escaped s else
  String.join (pieces.zipIdx.map fun (s, i) =>
    if i % 2 == 0 then escaped s
    else if s.toList.any fun c => ["{", "}", "\\", "*"].contains c.toString then s!"<code>{escaped s}</code>"
    else s!"\{@code {s}}")

def documented (doc : Option String) (what : Format) : Format := commented (s!"/** {·} */") "/**" " * " " */" doc what

def doc (d : Option String) (params : List String) (what : Format) : P Format := do
  return documented (← d.mapM fun d => return javadoc (← docText d params)) what

/-- The comments of the fields are part of the one for the record. -/
def recordDoc (d : Option String) (fs : List Field) (what : Format) : P Format := do
  let text (d : String) : P String := return javadoc (← docText d (fs.map (·.name)))
  let params ← fs.filterMapM fun f => do
    let own ← f.doc.mapM text
    let own := if !((← behind f.type) matches .opt _) then own else match own with
      | some d => some (d ++ (if ((d.splitOn "\n").getLastD "").length > 80 then "\n" else " ") ++ "It can be {@code null}.")
      | none => some "can be {@code null}"
    return own.map fun d => s!"@param {names.field f.name} {"\n    ".intercalate (d.splitOn "\n")}"
  let all := (← d.mapM text).toList ++ (if d.isSome && !params.isEmpty then [""] else []) ++ params
  return documented (if all.isEmpty then none else some ("\n".intercalate all)) what

/-- The structures that the core makes changed copies of. -/
def updated (p : Program) : NameSet := .ofList (p.decls.flatMap fun d => match d with
  | .const _ _ _ e | .func _ _ _ _ e => e.all.filterMap fun | .update n .. => Option.some n | _ => Option.none
  | _ => [])

/-- `builder`, which takes the fields without a default, `toBuilder` for a changed copy, and the class for both. -/
def builder (n : Name) (fs : List Field) (isUpdated : Bool) : P (List Format) := do
  let t ← typeName n
  let hasDefaults := fs.any (·.default.isSome)
  if !hasDefaults && !isUpdated then return []
  let given := fs.filter (·.default.isNone)
  let params ← given.mapM fun f => return f!"{← ty f.type} {names.field f.name}"
  let start ← fs.mapM fun f => do match f.default with
    | some e => return f!"{names.field f.name} = {(← dialect.ex e).text};"
    | none => return f!"this.{names.field f.name} = {names.field f.name};"
  let blank : Format := ""
  return (if hasDefaults then [
      documented (some "Starts with the defaults of the core for all other fields.")
        ("public static Builder builder" ++ args params ++ " " ++ braces ["return new Builder" ++ args (given.map fun f => f!"{names.field f.name}") ++ ";"]), blank] else []) ++
    [ documented (some "Starts with the values of this one.") ("public Builder toBuilder() " ++ braces ["return new Builder(this);"]), blank,
      "public static final class Builder " ++ braces ((← fs.mapM fun f => return f!"private {← ty f.type} {names.field f.name};") ++ [blank] ++
        (if hasDefaults then ["private Builder" ++ args params ++ " " ++ braces start, blank] else []) ++
        [f!"private Builder({t} from) " ++ braces (fs.map fun f => f!"{names.field f.name} = from.{names.field f.name};"), blank] ++
        (← fs.flatMapM fun f => do
          let name := names.field f.name
          return [f!"public Builder {name}({← ty f.type} {name}) " ++ braces [f!"this.{name} = {name};", "return this;"], blank]) ++
        [f!"public {t} build() " ++ braces ["return " ++ (callOf s!"new {t}" (fs.map fun f => (names.field f.name : Code))).text ++ ";"]])]

/-- Public for an adapter, visible to the other classes of the core, or private. -/
def access (n : Name) : P String := do
  let program := (← read).program
  return if program.entries.contains n then "public " else if program.exported.contains n then "" else "private "

def decl (updated : NameSet) (d : Decl) : P (List Format) := within d.name do
  match d with
  | .alias .. => return []
  | .enum n c cs =>
    let cases ← cs.mapM fun c => do doc c.doc [] f!"{short (← ctorName n c.name)},"
    return [← doc c [] (f!"public enum {← typeName n} " ++ braces cases)]
  | .record n c fs =>
    let parts ← fs.mapM fun f => return f!"{← ty f.type} {names.field f.name}"
    return [← recordDoc c fs (f!"public record {← typeName n}" ++ args parts ++ " " ++ braces (← builder n fs (updated.contains n)))]
  | .union n c cs =>
    let t ← typeName n
    let all ← cs.mapM fun c => return short (← ctorName n c.name)
    let cases ← cs.mapM fun c => do
      let parts ← c.fields.mapM fun f => return f!"{← ty f.type all} {names.field f.name}"
      recordDoc c.doc c.fields (f!"record {short (← ctorName n c.name)}" ++ args parts ++ f!" implements {t} \{}")
    return [← doc c [] (f!"public sealed interface {t} " ++ braces cases)]
  | .const n c t e =>
    let (name, access) := (← valueName n, ← access n)
    let body ← dialect.body e
    if !e.isStatement then return [← doc c [] f!"{access}static final {← ty t} {upper name} = {(← dialect.ex e).text};"]
    return [f!"private static {← ty t} {name}() " ++ braces body,
      ← doc c [] f!"{access}static final {← ty t} {upper name} = {name}();"]
  | .func n c ps r e => withVars ps do
    let params ← ps.mapM fun (x, t) => return f!"{← ty t} {← varName x}"
    return [← doc c (ps.map (·.1)) (f!"{← access n}static {← ty r} {← valueName n}" ++ args params ++ " " ++ braces (← dialect.body e))]

/-! ## JSON -/

/-- The class with the functions that read and write a type. -/
def wireHome (n : Name) : P String := do
  let some f := (← read).program.files.find? (·.decls.any (·.name == n)) | fail s!"{n} isn't in any file"
  return if f.isCore then "Wire" else classOf f

/-- The function that reads a type, and the one that writes it. -/
partial def codecs (t : Ty) : P (String × String) := do
  match ← behind t with
  | .bool => return ("Place::flag", "Writer::flag")
  | .nat => return ("Place::nat", "Writer::number")
  | .int => return ("Place::integer", "Writer::number")
  | .str => return ("Place::text", "Writer::text")
  | .list a => let (r, w) ← codecs a; return (s!"Place.list({r})", s!"Writer.list({w})")
  | .opt a => let (r, w) ← codecs a; return (s!"Place.option({r})", s!"Writer.option({w})")
  | .pair a b =>
    let ((r, w), (r', w')) := (← codecs a, ← codecs b)
    return (s!"Place.pair({r}, {r'})", s!"Writer.pair({w}, {w'})")
  | .named n => let (h, t) := (← wireHome n, ← typeName n); return (s!"{h}::read{t}", s!"{h}::write{t}")
  | .unit | .fn .. => fail "a type that JSON doesn't have"

/-- The type that is JSON itself. -/
def json (n : Name) (t : String) : P (List Format) := do
  let (field, number) ← jsonShape
  let read (shape c value : String) : P Format := return f!"case Json.{shape} it -> new {← ctorName n c}({value});"
  let write (c way : String) : P Format := return f!"case {← ctorName n c} it -> {way}(it.{names.field (field c)}());"
  let own := s!"{← wireHome n}::"
  return [
    f!"public static {t} read{t}(Place at) " ++ braces ["return switch (at.value()) {" ++ nest 2 (hard ++ lines [
      ← read "Null" "null" "",
      ← read "Flag" "bool" "it.value()",
      ← read "Number" "num" s!"{← valueName number}(it.text())",
      ← read "Text" "str" "it.text()",
      ← read "Items" "list" s!"Place.list({own}read{t}).apply(at)",
      ← read "Fields" "obj" s!"at.fields({own}read{t})"]) ++ hard ++ "};"],
    f!"public static void write{t}(Writer to, {t} x) " ++ braces ["switch (x) " ++ braces [
      f!"case {← ctorName n "null"} it -> to.none();",
      ← write "bool" "to.flag",
      ← write "num" "to.raw",
      ← write "str" "to.text",
      f!"case {← ctorName n "list"} it -> Writer.list({own}write{t}).accept(to, it.{names.field (field "list")}());",
      f!"case {← ctorName n "obj"} it -> to.fields(it.{names.field (field "obj")}(), {own}write{t});"]]]

def codec (d : Decl) : P (List Format) := within d.name do
  let quoted (names : List String) : Format := args (names.map fun n => text (quote n))
  let reads (fs : List Field) : P (List Format) := fs.mapM fun f => do
    let (r, _) ← codecs f.type
    return (if f.default.isSome then callOf "at.fieldOr" [quote f.name, r, s!"other.{names.field f.name}()"]
      else callOf "at.field" [quote f.name, r]).text
  -- The defaults come from the builder. That way, a recording that leaves out a field checks them.
  let others (t : String) (fs : List Field) : P (List Format) := do
    if fs.all (·.default.isNone) then return []
    let nothing ← (fs.filter (·.default.isNone)).mapM fun f => return text (match ← ty f.type with
      | "long" => "0"
      | "boolean" => "false"
      | _ => "null")
    return [f!"var other = {t}.builder" ++ args nothing ++ ".build();"]
  let writes (fs : List Field) (x : String) : P (List Format) := fs.mapM fun f => do
    return (callOf "to.field" [quote f.name, s!"{x}.{names.field f.name}()", (← codecs f.type).2]).text ++ ";"
  match d with
  | .record n _ fs =>
    let t ← typeName n
    return [
      f!"public static {t} read{t}(Place at) " ++
        braces (["at.only" ++ quoted (fs.map (·.name)) ++ ";"] ++ (← others t fs) ++ [f!"return new {t}" ++ args (← reads fs) ++ ";"]),
      f!"public static void write{t}(Writer to, {t} x) " ++ braces ([text "to.open();"] ++ (← writes fs "x") ++ [text "to.close();"])]
  | .enum n _ cs =>
    let t ← typeName n
    let ins ← cs.mapM fun c => return f!"case {quote c.name} -> {← ctorName n c.name};"
    let outs ← cs.mapM fun c => return f!"case {short (← ctorName n c.name)} -> {quote c.name};"
    return [
      f!"public static {t} read{t}(Place at) " ++ braces ["return switch (at.oneOf" ++ quoted (cs.map (·.name)) ++ ") {" ++
        nest 2 (hard ++ lines (ins ++ [text "default -> throw Prelude.unreachable();"])) ++ hard ++ "};"],
      f!"public static void write{t}(Writer to, {t} x) " ++ braces ["to.text(switch (x) {" ++ nest 2 (hard ++ lines outs) ++ hard ++ "});"]]
  | .union n _ cs =>
    let t ← typeName n
    if ← isJson n then return ← json n t
    let ins ← cs.mapM fun c => do
      let name ← ctorName n c.name
      return f!"case {quote c.name} -> " ++ braces (["at.only" ++ quoted ("kind" :: c.fields.map (·.name)) ++ ";"] ++ (← others name c.fields) ++
        [f!"yield new {name}" ++ args (← reads c.fields) ++ ";"])
    let outs ← cs.mapM fun c => return f!"case {← ctorName n c.name} it -> " ++ (match ← writes c.fields "it" with
      | [] => f!"to.kind({quote c.name});"
      | fs => braces (f!"to.kind({quote c.name});" :: fs))
    return [
      f!"public static {t} read{t}(Place at) " ++ braces ["return switch (at.kind" ++ quoted (cs.map (·.name)) ++ ") {" ++
        nest 2 (hard ++ lines (ins ++ [text "default -> throw Prelude.unreachable();"])) ++ hard ++ "};"],
      f!"public static void write{t}(Writer to, {t} x) " ++ braces ["to.open();", "switch (x) " ++ braces outs, "to.close();"]]
  | _ => return []

/-! ## Files -/

def package : String := "com.decorumhq.decorum.internal"

/-- The classes that the code may need, besides those of the core. -/
def library : List String :=
  ["Json", "Pair", "Place", "Prelude", "Writer"].map (s!"{package}.{·}") ++
  ["java.util.Arrays", "java.util.Collections", "java.util.List", "java.util.Objects", "java.util.function.BiConsumer",
   "java.util.function.BiFunction", "java.util.function.Function"]

/-- The names that each class of the core has for the others. -/
def owners : P (List (String × List String)) := do
  (← read).program.files.mapM fun f => return (classOf f, ← f.decls.mapM fun d => do
    if d.isType then typeName d.name else
    let name ← valueName d.name
    return if ← isConst d.name then upper name else name)

def fileOf (owners : List (String × List String)) (name : String) (about : Option String) (body : List Format) : String × String :=
  let code := "\n\n".intercalate ((text s!"private {name}() \{}" :: body).map fun f => "  " ++ layout 118 (nest 2 f))
  let used := identifiers code
  -- A file only uses the ones before it. Without this, a field with the name of a function would count as well.
  let core := ((owners.takeWhile (·.1 != name)).filter fun (_, names) => names.any used.contains).map fun (c, _) => s!"import static {package}.core.{c}.*;"
  let others := (library.filter fun c => used.contains (short c)).map (s!"import {·};")
  let imports := String.join ([core, others].filterMap fun l => if l.isEmpty then none else some ("\n".intercalate l ++ "\n\n"))
  let about := match about with
    | some d => "/*\n" ++ marked " * " d ++ "\n */\n"
    | none => ""
  (name ++ ".java", s!"package {package}.core;\n\n{imports}{about}public final class {name} \{\n{code}\n}\n")

def print : P (List (String × String)) := do
  let program := (← read).program
  let files ← coreFiles
  let owners ← owners
  let updated := updated program
  let codes ← files.mapM fun f => return fileOf owners (classOf f) (← f.doc.mapM (docText ·)) (← f.decls.flatMapM (decl updated))
  let wired ← wiredIn files
  return codes ++ [fileOf owners "Wire" (some aboutWire) (← wired.flatMapM codec)]

def printTests : P (List (String × String)) := do
  let program := (← read).program
  let owners ← owners
  let updated := updated program
  let codes ← (← testFiles).mapM fun f => do
    let own ← wiredIn [f]
    return fileOf owners (classOf f) (← f.doc.mapM (docText ·)) ((← f.decls.flatMapM (decl updated)) ++ (← own.flatMapM codec))
  let calls ← (← callable).mapM fun (n, ps, r) => do
    let args ← ps.zipIdx.mapM fun ((_, t), i) => return s!"at.item({i}, {(← codecs t).1})"
    let name ← valueName n
    let call := if ← isConst n then upper name else s!"{name}({", ".intercalate args})"
    return text s!"case {quote (program.recorded n)} -> (at, to) -> to.value({call}, {(← codecs r).2});"
  let types ← (← readable).mapM fun n => do
    let (r, w) ← codecs (.named n)
    return text s!"case {quote (program.recorded n)} -> (at, to) -> to.value(at.read({r}), {w});"
  let table (doc name : String) (rows : List Format) : Format := documented (some doc)
    (f!"public static BiConsumer<Place, Writer> {name}(String name) " ++ braces ["return switch (name) {" ++
      nest 2 (hard ++ lines (rows ++ [text "default -> null;"])) ++ hard ++ "};"])
  return codes ++ [fileOf owners "Cases" none [
    table "Every function that a recording can call. The place is the list of arguments." "call" calls,
    table "Every type that a recording can read and write again." "type" types]]

end Java

def java : Language where
  name := "java"
  names := Java.names
  passes := [questions, loops, hoist {}, fun _ => narrow, rename {}, pin]
  core := "adapters/java/src/main/java/com/decorumhq/decorum/internal/core"
  tests := "adapters/java/src/test/java/com/decorumhq/decorum/internal/core"
  print := Java.print
  printTests := Java.printTests

end Render
