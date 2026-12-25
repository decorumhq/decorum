import Render.Dialect
import Render.Passes

/-!
# A language

`Language` is everything that `lake exe render` needs to know. To add one, write a file like `Render/Go.lean` with a value of this
type, add it to `languages` in `core/Main.lean`, and write its prelude and its replay program by hand. `docs/inside/languages.md`
goes through it step by step.
-/

namespace Render
open Lean (Name NameSet)

abbrev Pass := Names → Program → Except String Program

structure Language where
  /-- As in `lake exe render go`. -/
  name : String
  names : Names
  /-- What the language can't do, in this order. -/
  passes : List Pass := []
  /-- The folder with the generated core, from the root of the repository. Nothing else may be in it. -/
  core : String
  /-- The folder with the generated functions that only the tests need. -/
  tests : String
  /-- Prints the core: paths inside the folder, and what's in the files. `P` has the program after the passes. -/
  print : P (List (String × String))
  /-- Prints the functions from `Conformance.Operations`, and the ones that call a function or read a type by its name. -/
  printTests : P (List (String × String))
  /-- The first line of every file. Files that begin differently were written by somebody, so they're never touched. -/
  first : String := "// Generated from core/ by `lake exe render`. Don't edit it."
  /-- A program that reads a file from standard input and writes it with the usual layout. -/
  format : Option (String × Array String) := none

/-! ## Parts of a program -/

/-- What only the tests need is in `Conformance`, everything else in `Decorum`. -/
def File.isCore (f : File) : Bool := f.module.getRoot != `Conformance

def coreFiles : P (List File) := return (← read).program.files.filter (·.isCore)
def testFiles : P (List File) := return (← read).program.files.filter (!·.isCore)

/-- The text of a constant that's a table. A language that can include a file when it compiles gets it as a file. -/
def Decl.table? : Decl → Option String
  | .const _ _ _ (.lit (.str s)) => if 1000 < s.length then some s else none
  | _ => none

/-- Where the file for a table is, inside the folder with the generated code. -/
def tablePath (n : Name) : P String := return s!"tables/{snake ((← read).program.parts n)}.txt"

/-- The files for all tables. -/
def tables : P (List (String × String)) := do
  (← coreFiles).flatMapM fun f => f.decls.filterMapM fun d => d.table?.mapM fun text => return (← tablePath d.name, text)

/-- The types in these files that are read from JSON and written as JSON. -/
def wiredIn (files : List File) : P (List Decl) := do
  let program := (← read).program
  return (files.flatMap (·.decls)).filter fun d => program.wire.contains d.name

/-- What to say above the file that reads and writes them. -/
def aboutWire : String := "Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is."

/-- `Decorum.Text.Words` is `["text", "words"]`. -/
def File.path (f : File) : List String := f.module.components.tail.flatMap fun c => [snake [c.toString]]

def Decl.refs : Decl → List Name
  | .const _ _ _ e | .func _ _ _ _ e => e.refs
  | .record _ _ fs => fs.flatMap fun f => (f.default.map Ex.refs).getD []
  | _ => []

partial def Pat.types : Pat → List Name
  | .ctor t _ fs | .record t fs => t :: fs.flatMap (·.2.types)
  | .succ p | .some p => p.types
  | .cons a b | .pair a b => a.types ++ b.types
  | _ => []

/-- The types that a declaration names. -/
def Decl.types (d : Decl) : List Name :=
  let inside (e : Ex) : List Name := e.all.flatMap fun
    | .record t _ | .update t .. | .ctor t .. | .isCtor _ t _ | .part _ t .. => [t]
    | .none t | .list t _ | .bind _ t .. => t.names
    | .lam ps _ r => r.names ++ ps.flatMap (·.2.names)
    | .cases ss as _ => ss.flatMap (·.2.names) ++ as.flatMap fun (ps, _) => ps.flatMap Pat.types
    | _ => []
  match d with
  | .const _ _ t e => t.names ++ inside e
  | .func _ _ ps r e => ps.flatMap (·.2.names) ++ r.names ++ inside e
  | .record _ _ fs => d.names ++ fs.flatMap fun f => (f.default.map inside).getD []
  | d => d.names

/-- Whether a constant should be worked out only once: it needs more than putting its parts together. -/
def Ex.isWork (e : Ex) : Bool := e.all.any fun
  | .call .. | .apply .. => true
  | .op o _ => o != .strAppend
  | _ => false

/-- The functions that an adapter or another file calls. The rest can be private to their file. -/
def Program.exported (p : Program) : NameSet := Id.run do
  let mut out : NameSet := .ofList (p.entries ++ p.json.toList.map (·.2))
  for f in p.files do
    let own := NameSet.ofList (f.decls.map (·.name))
    for n in f.decls.flatMap (·.refs) do
      if !own.contains n then out := out.insert n
  return out

/-- The names in a piece of code, to find out what a file has to import. Comments and texts don't count, but what's inside `${…}` in
JavaScript does. The names of fields don't count either: what follows a point or `::`, and what comes before a colon. -/
partial def identifiers (code : String) : Std.HashSet String :=
  go code.toList "" [] {}
where
  add (word : String) (seen : Std.HashSet String) := if word.isEmpty then seen else seen.insert word
  /-- `depth` has the number of open braces for each `${` around this place. -/
  go : List Char → String → List Nat → Std.HashSet String → Std.HashSet String
    | [], word, _, seen => add word seen
    | '.' :: '.' :: rest, word, depth, seen => go (rest.dropWhile (· == '.')) "" depth (add word seen)
    | '.' :: rest, word, depth, seen => go (rest.dropWhile fun c => c.isAlphanum || c == '_') "" depth (add word seen)
    | ':' :: ':' :: rest, word, depth, seen => go (rest.dropWhile fun c => c.isAlphanum || c == '_') "" depth (add word seen)
    | ':' :: rest, _, depth, seen => go rest "" depth seen
    | '/' :: '/' :: rest, word, depth, seen => go (rest.dropWhile (· != '\n')) "" depth (add word seen)
    | '/' :: '*' :: rest, word, depth, seen => go (comment rest) "" depth (add word seen)
    | '"' :: rest, word, depth, seen => go (text rest) "" depth (add word seen)
    | '`' :: rest, word, depth, seen => template rest depth (add word seen)
    | '{' :: rest, word, d :: depth, seen => go rest "" ((d + 1) :: depth) (add word seen)
    | '}' :: rest, word, 0 :: depth, seen => template rest depth (add word seen)
    | '}' :: rest, word, (d + 1) :: depth, seen => go rest "" (d :: depth) (add word seen)
    | c :: rest, word, depth, seen =>
      if c.isAlphanum || c == '_' then go rest (word.push c) depth seen else go rest "" depth (add word seen)
  template : List Char → List Nat → Std.HashSet String → Std.HashSet String
    | '\\' :: _ :: rest, depth, seen => template rest depth seen
    | '`' :: rest, depth, seen => go rest "" depth seen
    | '$' :: '{' :: rest, depth, seen => go rest "" (0 :: depth) seen
    | _ :: rest, depth, seen => template rest depth seen
    | [], _, seen => seen
  comment : List Char → List Char
    | '*' :: '/' :: rest => rest
    | _ :: rest => comment rest
    | [] => []
  text : List Char → List Char
    | '\\' :: _ :: rest => text rest
    | '"' :: rest => rest
    | _ :: rest => text rest
    | [] => []

/-! ## JSON

The format follows the types: `null` for `none`, an array of two for a pair, a text for an enumeration, and an object with a `kind`
for a union. Field names stay as they are in Lean, whatever the language calls them. `core/Conformance/Wire.lean` is the same
in Lean, and `conformance/README.steps.md` has the rules for reading and the texts of the errors. -/

/-- The types that have to be read from JSON and written as JSON, in the order of the declarations. -/
def isWired (n : Name) : P Bool := return (← read).program.wire.contains n

/-- Whether values of this type are JSON themselves. -/
def isJson (n : Name) : P Bool := return ((← read).program.json.map (·.1)) == some n

/-- What a type needs to be JSON itself. The names of its fields don't matter. -/
def jsonKinds : List String := ["null", "bool", "num", "str", "list", "obj"]

/-- The one field that each constructor of the JSON type has, except `null`, and the function that writes its numbers. -/
def jsonShape : P ((String → String) × Name) := do
  let some (n, number) := (← read).program.json | fail "no type is marked as JSON"
  let ctors ← ctorsOf n
  unless ctors.map (·.name) == jsonKinds do fail s!"{n} is marked as JSON, so its constructors have to be {", ".intercalate jsonKinds}"
  return (fun c => (((ctors.find? (·.name == c)).bind (·.fields.head?)).map (·.name)).getD "", number)

/-- Whether a value contains one that is JSON itself. -/
def holdsJson (t : Ty) : P Bool := do
  match (← read).program.json with
  | some (n, _) => contains t n
  | none => return false

/-- The entry points that a recording can call by name. -/
def callable : P (List (Name × List (String × Ty) × Ty)) := return (← read).program.callable

/-- The structures and unions that a recording can read by name. -/
def readable : P (List Name) := do
  (← read).program.decls.filterMapM fun d => do
    return if d.isType && !(d matches .alias ..) && (← isWired d.name) then some d.name else none

end Render
