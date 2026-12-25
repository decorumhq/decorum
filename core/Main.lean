import Render.Modules
import Render.TypeScript
import Render.Go
import Render.Rust
import Render.Python
import Render.Elixir
import Render.Java
import Render.Cpp
-- What gets printed is loaded when this runs. These imports only make sure that it's built before.
import Decorum
import Conformance.Operations
import Conformance.Texts

/-!
# Writes the core in other languages

`lake exe render` writes the core into every adapter, and `lake exe render go` into one. It says which files have changed. The
folders with generated code contain nothing else, so what's no longer needed there is deleted.
-/

open Lean Render

def languages : List Language := [typescript, go, rust, python, elixir, java, cpp]

unsafe def load : IO Program := do
  initSearchPath (← findSysroot)
  enableInitializersExecution
  let env ← importModules (imports.toArray.map fun m => { module := m }) {} (loadExts := true)
  let ctx : Core.Context := { fileName := "<render>", fileMap := default, maxHeartbeats := 0, maxRecDepth := 4000 }
  let (program, _) ← (takeOut.run' : CoreM Program).toIO ctx { env }
  return program

/-- Every operation that the core uses has to be tested. -/
def untested (p : Program) : List String :=
  let used (files : List File) : List String := (files.flatMap fun f => f.decls.flatMap fun d => match d with
    | .const _ _ _ e | .func _ _ _ _ e => e.all.filterMap fun | .op o _ => Option.some o.name | _ => Option.none
    | _ => []).eraseDups
  let (core, tests) := p.files.partition (·.isCore)
  let known := used tests
  (used core).filter fun o => !known.contains o

/-- Every table has to be compared, too. -/
def unread (p : Program) : List String :=
  let (core, tests) := p.files.partition (·.isCore)
  let known := tests.flatMap fun f => f.decls.flatMap (·.refs)
  ((core.flatMap (·.decls)).filter fun d => d.table?.isSome && !known.contains d.name).map (toString ·.name)

/-- On Linux, `lake exe` makes every program look for libraries among Lean's first, and some of those are too old for Elixir. -/
def formatterEnv : IO (Array (String × Option String)) := do
  let some path ← IO.getEnv "LD_LIBRARY_PATH" | return #[]
  let lean := (← findSysroot).toString
  let others := (path.splitOn ":").filter (!·.startsWith lean)
  return #[("LD_LIBRARY_PATH", if others.isEmpty then none else some (":".intercalate others))]

/-- Runs the language's own formatter. -/
def layout (l : Language) (code : String) : IO String := do
  let some (cmd, args) := l.format | return code
  let child ← IO.Process.spawn { cmd, args, env := ← formatterEnv, stdin := .piped, stdout := .piped, stderr := .piped }
  let (stdin, child) ← child.takeStdin
  let out ← IO.asTask (child.stdout.readToEnd) .dedicated
  stdin.putStr code
  stdin.flush
  let _ := stdin
  let error ← child.stderr.readToEnd
  let code' ← IO.ofExcept out.get
  if (← child.wait) != 0 then
    -- The first number in the message is that of the line.
    let at_ := ((error.splitOn ":").findSome? (·.trimAscii.toString.toNat?)).getD 1
    let place := "\n".intercalate (((code.splitOn "\n").drop (at_ - 3)).take 5)
    throw (IO.userError s!"{cmd} refuses the code for {l.name}: {error}{place}")
  return code'

/-- 127 is how a shell says that there's no such command. -/
def hasFormatter (l : Language) : IO Bool := do
  let some (cmd, args) := l.format | return true
  try return (← IO.Process.output { cmd, args, env := ← formatterEnv } (some "")).exitCode != 127
  catch _ => return false

partial def filesIn (dir : System.FilePath) : IO (List System.FilePath) := do
  -- Python puts its own files next to the code.
  if !(← dir.pathExists) || dir.fileName == some "__pycache__" then return []
  (← dir.readDir).toList.flatMapM fun e => do if ← e.path.isDir then filesIn e.path else return [e.path]

/-- Tables are data without a first line that says where they're from. Nothing else is in their folder. -/
def isTable (path : String) : Bool := path.startsWith "tables/"

/-- Writes the files of one folder, deletes the ones that aren't generated any more, and returns the paths of what has changed. -/
def store (root : System.FilePath) (folder first : String) (files : List (String × String)) : IO (List String) := do
  let dir := root / folder
  let mut changed := []
  for (path, code) in files do
    let file := dir / path
    let old ← if ← file.pathExists then some <$> IO.FS.readFile file else pure none
    if old == some code then continue
    if let some old := old then
      unless isTable path || old.startsWith first do throw (IO.userError s!"{file} wasn't generated, so it can't be replaced")
    if let some parent := file.parent then IO.FS.createDirAll parent
    IO.FS.writeFile file code
    changed := s!"{folder}/{path}" :: changed
  for file in ← filesIn dir do
    unless files.any fun (path, _) => dir / path == file do
      unless file.parent == some (dir / "tables") || (← IO.FS.readFile file).startsWith first do
        throw (IO.userError s!"{file} wasn't generated, so it can't be there")
      IO.FS.removeFile file
      changed := s!"{file} is gone" :: changed
  return changed.reverse

def write (root : System.FilePath) (p : Program) (l : Language) : IO Unit := do
  let passed := l.passes.foldlM (init := p) fun p pass => pass l.names p
  let p ← IO.ofExcept (passed.mapError (s!"{l.name}: " ++ ·))
  let env := Env.of p l.names
  let clashes := env.clashes
  unless clashes.isEmpty do throw (IO.userError s!"{l.name}: these names would mean two things: {", ".intercalate clashes}")
  let mut changed := []
  for (folder, print) in [(l.core, l.print), (l.tests, l.printTests)] do
    let files ← IO.ofExcept ((print env).mapError (s!"{l.name}: " ++ ·))
    let files ← files.mapM fun (path, code) => return (path, ← if isTable path then pure code else layout l s!"{l.first}\n\n{code}")
    changed := changed ++ (← store root folder l.first files)
  if changed.isEmpty then IO.println s!"{l.name}: nothing has changed"
  for path in changed do IO.println s!"{l.name}: {path}"

unsafe def main (args : List String) : IO UInt32 := do
  let names := languages.map (·.name)
  if args.any fun a => !names.contains a then
    IO.eprintln s!"usage: lake exe render [{" | ".intercalate names}]"
    return 1
  let program ← load
  let missing := untested program
  unless missing.isEmpty do
    throw (IO.userError s!"core/Conformance/Operations.lean has no function for {", ".intercalate missing}")
  let missing := unread program
  unless missing.isEmpty do throw (IO.userError s!"`tables` in core/Conformance/Texts.lean doesn't have {", ".intercalate missing}")
  let mut skipped := false
  for l in languages do
    unless args.isEmpty || args.contains l.name do continue
    if ← hasFormatter l then write ".." program l else
      IO.eprintln s!"{l.name} isn't generated, because its formatter is missing. CONTRIBUTING.md lists what you need."
      skipped := true
  -- On your own computer you may only have the languages that you work on.
  return if skipped && (← IO.getEnv "CI").isSome then 1 else 0
