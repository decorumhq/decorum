# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Admission
alias DecorumAI.Core.Agent
alias DecorumAI.Core.Aside
alias DecorumAI.Core.Deed
alias DecorumAI.Core.Exchange
alias DecorumAI.Core.Fact
alias DecorumAI.Core.Failure
alias DecorumAI.Core.Input
alias DecorumAI.Core.Known
alias DecorumAI.Core.Links
alias DecorumAI.Core.Lookout
alias DecorumAI.Core.Message
alias DecorumAI.Core.Need
alias DecorumAI.Core.Note
alias DecorumAI.Core.Notes
alias DecorumAI.Core.Omission
alias DecorumAI.Core.Order
alias DecorumAI.Core.Prompt
alias DecorumAI.Core.Question
alias DecorumAI.Core.Repeat
alias DecorumAI.Core.Run
alias DecorumAI.Core.Split
alias DecorumAI.Core.State
alias DecorumAI.Core.Suppose
alias DecorumAI.Core.Thought
alias DecorumAI.Core.Tongue
alias DecorumAI.Core.Turn
alias DecorumAI.Core.Value
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Input do
  @moduledoc """
  A value that something else was made from.
  """

  @enforce_keys [:fact, :value, :trust]
  defstruct [:fact, :value, :trust]

  @type t :: %__MODULE__{fact: String.t(), value: Value.t(), trust: Agent.trust()}
end

defmodule DecorumAI.Core.Known do
  @moduledoc """
  An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
  its inputs still count and have the same values; see `State.look`.
  """

  @enforce_keys [:fact, :value, :trust, :since]
  defstruct [:fact, :value, :trust, :since, inputs: [], firm: false, spent: false, turn: 0]

  @type t :: %__MODULE__{
          fact: String.t(),
          value: Value.t(),
          trust: Agent.trust(),
          inputs: [Input.t()],
          since: Agent.time(),
          # Whether this is a finished act. Its `inputs` are what the user gave for it. It stays done when one of
          # them is forgotten, but it no longer counts when one of them gets another value.
          firm: boolean(),
          # Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
          # since, or has named another value that couldn't be noted yet.
          spent: boolean(),
          # What the user says from this turn on was said after this was noted, so it can correct this value. For
          # something that was looked up or supplied, `turn` tells whether the value is new since the model last
          # spoke.
          turn: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Run do
  @moduledoc """
  Application code that has been started and hasn't returned yet.
  """

  @enforce_keys [:id, :fact, :inputs, :since]
  defstruct [
    :id,
    :fact,
    :inputs,
    :since,
    roots: [],
    told: false,
    late: false,
    aside: false,
    again: false,
    past: false
  ]

  @type t :: %__MODULE__{
          id: non_neg_integer(),
          fact: String.t(),
          inputs: [Input.t()],
          # What the user, the application and the model gave for it, traced back through any lookups in between.
          roots: [Input.t()],
          since: Agent.time(),
          # Whether the user has been told to wait for this.
          told: boolean(),
          # Whether it took too long. The engine no longer waits for it, but a late result still counts.
          late: boolean(),
          # Whether this is a what-if. Its result is told to the model and doesn't change anything that is known.
          aside: boolean(),
          # Whether the user asked for it once more while it was running.
          again: boolean(),
          # Whether the user asked for something else while it was running. New values are then taken to be for that
          # other request.
          past: boolean()
        }
end

defmodule DecorumAI.Core.Failure do
  @moduledoc false

  @enforce_keys [:id, :fact, :inputs, :reason]
  defstruct [
    :id,
    :fact,
    :inputs,
    :reason,
    roots: [],
    broke: false,
    again: false,
    aside: false,
    free: false,
    worded: false,
    stale: []
  ]

  @type t :: %__MODULE__{
          # The id of the run that failed.
          id: non_neg_integer(),
          fact: String.t(),
          inputs: [Input.t()],
          roots: [Input.t()],
          reason: String.t(),
          # Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
          # whether it was done.
          broke: boolean(),
          # Whether the user wants it tried again with the same values. It still counts as an attempt.
          again: boolean(),
          # Whether this was a what-if.
          aside: boolean(),
          # Whether this doesn't count as an attempt.
          free: boolean(),
          # Whether the application code gave the exact words in which the user is told about this.
          worded: boolean(),
          # The facts that application code declared out of date with this "no".
          stale: [String.t()]
        }
end

defmodule DecorumAI.Core.Deed do
  @moduledoc """
  An act that is done.
  """

  @enforce_keys [:fact, :inputs, :value, :since]
  defstruct [:fact, :inputs, :value, :since]

  @type t :: %__MODULE__{
          fact: String.t(),
          inputs: [Input.t()],
          value: Value.t(),
          since: Agent.time()
        }
end

defmodule DecorumAI.Core.Turn do
  @moduledoc """
  One turn of the conversation: something that the user or the agent said.
  """

  @enforce_keys [:text]
  defstruct [
    :text,
    id: 0,
    who: :agent,
    plain: "",
    hearing: :heard,
    own: false,
    line: nil,
    inputs: [],
    roots: [],
    core: "",
    receipt: false,
    seen: nil
  ]

  @type t :: %__MODULE__{
          id: non_neg_integer(),
          who: State.speaker(),
          text: String.t(),
          # The user's words in lower case and without punctuation. Quotes are looked up in this.
          plain: String.t(),
          hearing: State.hearing(),
          # Whether these are the model's own words.
          own: boolean(),
          # The fact that this line belongs to, if it's a line of the configuration.
          line: String.t() | nil,
          inputs: [Input.t()],
          # What the user, the application and the model gave for the values in this line.
          roots: [Input.t()],
          # The part that the user has to hear even if they interrupt the rest: everything up to the last value.
          core: String.t(),
          # Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
          # again.
          receipt: boolean(),
          # The last turn of the agent that the user had seen when they started to say this, if the host knows.
          seen: non_neg_integer() | nil
        }
end

defmodule DecorumAI.Core.Question do
  @moduledoc """
  A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
  this is the last thing the agent said, because a later "yes" may be meant for something else.
  """

  @enforce_keys [:turn, :text, :fact, :inputs]
  defstruct [:turn, :text, :fact, :inputs, roots: []]

  @type t :: %__MODULE__{
          # The turn in which it was asked.
          turn: non_neg_integer(),
          # The part that the user heard.
          text: String.t(),
          fact: String.t(),
          inputs: [Input.t()],
          # What the user, the application and the model gave for the values in the question.
          roots: [Input.t()]
        }
end

defmodule DecorumAI.Core.Note do
  @moduledoc """
  A value that the model noted for a fact.
  """

  @enforce_keys [:fact, :value]
  defstruct [:fact, :value, quote: ""]

  @type t :: %__MODULE__{
          fact: String.t(),
          value: Value.t(),
          # The user's own words for it, in the same normalized form as `Turn.plain`.
          quote: String.t()
        }
end

defmodule DecorumAI.Core.Omission do
  @moduledoc """
  A fact that the user leaves out, because they don't have it or don't want to say.
  """

  @enforce_keys [:fact]
  defstruct [:fact, quote: ""]

  @type t :: %__MODULE__{
          fact: String.t(),
          # The words in which the user said so, in the same normalized form as `Turn.plain`.
          quote: String.t()
        }
end

defmodule DecorumAI.Core.Exchange do
  @moduledoc """
  A question and the reply to it. A separate model call reads them without the rest of the conversation, so
  that nothing said earlier can influence the result.
  """

  @enforce_keys [:question, :reply]
  defstruct [:question, :reply, without: []]

  @type t :: %__MODULE__{
          question: String.t(),
          reply: String.t(),
          # Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
          # one of them, it isn't a yes to exactly this question.
          without: [String.t()]
        }
end

defmodule DecorumAI.Core.Suppose do
  @moduledoc """
  A lookup with other values than the ones that are known, for a question like "and what would it be for
  fifty?"
  """

  @enforce_keys [:fact, :given]
  defstruct [:fact, :given]

  @type t :: %__MODULE__{fact: String.t(), given: [Note.t()]}
end

defmodule DecorumAI.Core.Notes do
  @moduledoc """
  Everything that a model can pass to the engine in one note, apart from the words to say.
  """

  defstruct facts: [],
            want: [],
            drop: [],
            asked: [],
            without: [],
            suppose: [],
            wait: false,
            human: false,
            bye: nil,
            faults: []

  @type t :: %__MODULE__{
          facts: [Note.t()],
          # What the user asks for. The first one is what they want most.
          want: [String.t()],
          drop: [String.t()],
          # The facts that the model has just asked the user for.
          asked: [String.t()],
          # What the user leaves out.
          without: [Omission.t()],
          suppose: [Suppose.t()],
          # Whether the user asked for a moment.
          wait: boolean(),
          # Whether the user asked for a person, or needs one.
          human: boolean(),
          # The words with which the user says goodbye, or that they need nothing more.
          bye: String.t() | nil,
          # What the host couldn't parse, such as a date that isn't one. The model is told about it.
          faults: [String.t()]
        }
end

defmodule DecorumAI.Core.Thought do
  @moduledoc """
  A model call in progress.
  """

  @enforce_keys [:id, :since]
  defstruct [
    :id,
    :since,
    guess: nil,
    draft: "",
    question: nil,
    reading: nil,
    words: "",
    muted: false,
    mending: false,
    shown: [],
    asked: [],
    wants: [],
    asides: [],
    failed: [],
    due: false,
    parting: false,
    vital: false,
    noted: false,
    notes: nil,
    finished: false
  ]

  @type t :: %__MODULE__{
          id: non_neg_integer(),
          since: Agent.time(),
          # The user's words so far in their normalized form, if the call was started before it was certain that the
          # user had finished. `draft` has the same words as they were written.
          guess: String.t() | nil,
          draft: String.t(),
          # The question that the user may have just answered. A separate call reads whether the reply was a yes.
          question: Question.t() | nil,
          reading: State.reading() | nil,
          # Words of the model that are held back until `State.thought_held?` is false and the check for `Step.watch` facts is done.
          words: String.t(),
          # Whether the rest of the model's words are dropped. This is the case when the user said yes and the
          # engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `mending` is set.
          muted: boolean(),
          # Whether the model has already asked the user something and is only called again to correct its note. Its
          # words aren't said, because it would ask the same question again.
          mending: boolean(),
          # The facts that the model was told are missing, and in `asked` the ones that it says it asked for.
          shown: [String.t()],
          asked: [String.t()],
          # The requests that the model was told about. If it notes one of them again, that isn't a new request.
          wants: [String.t()],
          # The results of what-ifs that the model was told.
          asides: [String.t()],
          # The runs that the model was told have failed.
          failed: [non_neg_integer()],
          # Whether the model was told something that the user has to hear before the engine may ask for a yes.
          due: boolean(),
          # Whether the model was asked if the user really wants to leave.
          parting: boolean(),
          # Whether the model still has to note something that the user said. Such a call goes on even after the
          # user has left.
          vital: boolean(),
          # Whether the model has written its note. Any words that come after it are ignored.
          noted: boolean(),
          # The note, while it's held back together with the words.
          notes: Notes.t() | nil,
          finished: boolean()
        }
end

defmodule DecorumAI.Core.Lookout do
  @moduledoc """
  A separate model call that checks the user's words for the `Step.watch` facts.
  """

  @enforce_keys [:id, :since]
  defstruct [:id, :since, guess: nil, late: false, found: nil]

  @type t :: %__MODULE__{
          id: non_neg_integer(),
          since: Agent.time(),
          # The user's words, if the call was started before it was certain that the user had finished.
          guess: String.t() | nil,
          # Whether it took too long. The reply no longer waits for it, but the result still counts when it
          # arrives.
          late: boolean(),
          # The result, while it isn't certain yet that the user has said these words.
          found: [Note.t()] | nil
        }
end

defmodule DecorumAI.Core.Message do
  @moduledoc """
  One message of the conversation, as the model sees it.
  """

  @enforce_keys [:who, :text]
  defstruct [:who, :text]

  @type t :: %__MODULE__{who: State.speaker(), text: String.t()}
end

defmodule DecorumAI.Core.Prompt do
  @moduledoc false

  @enforce_keys [:system, :messages, :situation]
  defstruct [:system, :messages, :situation]

  @type t :: %__MODULE__{
          # The instructions. They stay the same for the whole conversation, so providers can cache them.
          system: String.t(),
          # The conversation so far. It only grows, so providers can cache this too.
          messages: [Message.t()],
          # The current situation. It comes last.
          situation: String.t()
        }
end

defmodule DecorumAI.Core.Aside do
  @moduledoc """
  The result of a what-if.
  """

  @enforce_keys [:fact, :inputs, :text]
  defstruct [:fact, :inputs, :text, turn: nil]

  @type t :: %__MODULE__{
          fact: String.t(),
          inputs: [Input.t()],
          # The result as the model is told.
          text: String.t(),
          # The turn in which the model told the user about this. They may not have heard it yet.
          turn: non_neg_integer() | nil
        }
end

defmodule DecorumAI.Core.Admission do
  @moduledoc """
  A record that the user has been told about a failed run.
  """

  @enforce_keys [:run, :turn]
  defstruct [:run, :turn]

  @type t :: %__MODULE__{
          run: non_neg_integer(),
          # The turn in which the model told the user about this. They may not have heard it yet.
          turn: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Repeat do
  @moduledoc """
  The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
  note may only have been about the act that the user was waiting for.
  """

  @enforce_keys [:fact, :since]
  defstruct [:fact, :since]

  @type t :: %__MODULE__{
          fact: String.t(),
          # The number of the first model call that can know it. That call decides whether the user wants it once more.
          since: non_neg_integer()
        }
end

defmodule DecorumAI.Core.Split do
  @moduledoc false

  defstruct seen: [], kept: []

  @type t :: %__MODULE__{seen: Agent.line(), kept: Agent.line()}
end

defmodule DecorumAI.Core.State do
  @moduledoc """
  # What the engine remembers

  The state is a plain value. Together with the agent it determines everything the engine does next, so a
  conversation can be stored, resumed, replayed and tested without a model or a microphone.
  """

  defstruct known: [],
            wants: [],
            leaning: [],
            runs: [],
            failures: [],
            admitted: [],
            deeds: [],
            asides: [],
            talk: [],
            hidden: [],
            receipts: [],
            question: nil,
            asked: [],
            declined: [],
            thought: nil,
            lookouts: [],
            news: false,
            unread: false,
            settled: false,
            offered: [],
            latest: 0,
            due: false,
            refused: [],
            extra: 0,
            calls: 0,
            lost: 0,
            person: false,
            owed: nil,
            unanswered: false,
            urged: false,
            agreed: nil,
            vain: false,
            fillers: 0,
            filled: 0,
            missed: 0,
            quiet: nil,
            patient: false,
            recheck: [],
            sought: [],
            begged: [],
            waived: [],
            hints: [],
            repeats: [],
            rechecks: 0,
            lacked: [],
            nudged: 0,
            lull: false,
            leaving: false,
            gone: nil,
            over: false,
            next_id: 1,
            out: []

  @type t :: %__MODULE__{
          # The notebook. Use `State.look` to read it, because not every entry in it still counts.
          known: [Known.t()],
          # What the user has asked for, latest first. When the latest request is done, the engine goes back to the
          # one before.
          wants: [String.t()],
          # The facts that the user has given or was asked for, latest first. This decides which way the engine
          # continues with if there are several.
          leaning: [String.t()],
          runs: [Run.t()],
          failures: [Failure.t()],
          admitted: [Admission.t()],
          deeds: [Deed.t()],
          # The results of what-ifs.
          asides: [Aside.t()],
          # Everything that was said, oldest first.
          talk: [Turn.t()],
          # The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
          # would decline every time.
          hidden: [non_neg_integer()],
          # Lines about results that haven't been said yet: a `done` or `Step.unsure` line, or the words that came with a
          # "no".
          receipts: [Turn.t()],
          # The question that the user has heard and that is waiting for a yes.
          question: Question.t() | nil,
          # The questions that the user has heard so far. This is how the engine knows when to stop asking the same
          # thing.
          asked: [Question.t()],
          # The questions that the user said no to.
          declined: [Question.t()],
          thought: Thought.t() | nil,
          # The running checks for `Step.watch` facts.
          lookouts: [Lookout.t()],
          # Whether something happened that the model should respond to.
          news: boolean(),
          # Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
          # for a yes, and it starts no acts except those that the user has just agreed to and those that are
          # `Step.urgent?`.
          unread: boolean(),
          # Whether the user's last words have been noted without anything left to correct. A new request in a later
          # note is then the model's own idea, until the user speaks again.
          settled: boolean(),
          # What the model has offered the user, and they haven't answered yet. It isn't done until they accept.
          offered: [String.t()],
          # The first turn of what the user said last. Quotes from this turn on can change what is known.
          latest: non_neg_integer(),
          # Whether there is something that the model hasn't been told yet, and that the user has to hear before the
          # engine may ask for a yes.
          due: boolean(),
          # The mistakes in the model's last note, for the model to correct.
          refused: [String.t()],
          # The number of extra model calls to correct something, since the user last spoke or the application
          # supplied something that was missing.
          extra: non_neg_integer(),
          # The number of all model calls since then. Each call can lead to more work and that to the next call, so
          # there is a limit.
          calls: non_neg_integer(),
          # The number of model calls that have failed in a row.
          lost: non_neg_integer(),
          # Whether the user is talking right now.
          person: boolean(),
          # The time by which the user has to hear something, if they're waiting.
          owed: Agent.time() | nil,
          # Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
          # doesn't count as an answer.
          unanswered: boolean(),
          # Whether the model was called again because it had said nothing to the user.
          urged: boolean(),
          # The question that the user said yes to with their last words.
          agreed: String.t() | nil,
          # Whether nothing has been done after that yes so far, and the user doesn't know it.
          vain: boolean(),
          fillers: non_neg_integer(),
          # The number of fillers said in the whole conversation. This is used to take turns between them.
          filled: non_neg_integer(),
          # How many times in a row the agent was cut off although nobody interrupted it.
          missed: non_neg_integer(),
          # The time to check in, if nobody is talking.
          quiet: Agent.time() | nil,
          # Whether the user asked for a moment. The engine then waits longer before it checks in.
          patient: boolean(),
          # The values that the model has asked the user back about. Until the user has answered or the value has
          # changed, the engine doesn't ask for a yes, because their answer could be taken for one.
          recheck: [Input.t()],
          # What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
          # ask a question of its own, and the model is told not to ask again.
          sought: [String.t()],
          # What the model has asked the user for so far. A fact is in here once for each time the user said
          # something after being asked for it.
          begged: [String.t()],
          # The facts that the user leaves out, because they don't have them or don't want to say.
          waived: [String.t()],
          # What the user has said for a choice before the list was there, as the model noted it. The model is
          # reminded of it as soon as the list is there. This is cleared when the user says something else, because they
          # may have changed their mind.
          hints: [Note.t()],
          # Requests that only count if the model notes them again.
          repeats: [Repeat.t()],
          # In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
          # always lists something can't keep the engine from asking for a yes.
          rechecks: non_neg_integer(),
          # The facts that were missing when the application last supplied something that the model hasn't seen
          # yet.
          lacked: [String.t()],
          nudged: non_neg_integer(),
          # Whether the user has been silent for so long that the agent should check in.
          lull: boolean(),
          # Whether the conversation ends once the current work is done.
          leaving: boolean(),
          # Set once the user has left. Nothing is said any more, and the engine works on their last words until
          # this time.
          gone: Agent.time() | nil,
          over: boolean(),
          next_id: non_neg_integer(),
          # The effects of the current step, in order.
          out: [effect()]
        }

  @type speaker :: :person | :agent

  # It's being played or shown.
  @type hearing ::
          :saying
          | :heard
          # It was interrupted. `text` is only the part that the user heard.
          | :cut

  @doc """
  Whether this can be an answer to turn `turn`: the user said it after that turn, and they had already seen
  that turn when they started. Pressing a button doesn't count as words.
  """
  @spec turn_answers?(Turn.t(), non_neg_integer()) :: boolean()
  def turn_answers?(t, turn) do
    t.who == :person and t.plain != "" and turn < t.id and turn <= (t.seen || turn)
  end

  @doc """
  Whether these are the model's own words from this call.
  """
  @spec turn_of?(Turn.t(), non_neg_integer()) :: boolean()
  def turn_of?(t, call), do: t.id == call and t.own

  @doc """
  Whether the question contains a value of `fact`, or one that was made from it.
  """
  @spec question_about?(Question.t(), String.t()) :: boolean()
  def question_about?(q, fact), do: Enum.any?(q.inputs ++ q.roots, &(&1.fact == fact))

  @typedoc """
  How the reply to a `confirm` question was read.
  """
  # A clear yes to exactly this question.
  @type reading ::
          :yes
          | :no
          # Anything else, such as a question, a condition, a correction, or something unrelated.
          | :other

  @doc """
  Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
  their reply to a question is still being read.
  """
  @spec thought_held?(Thought.t()) :: boolean()
  def thought_held?(t), do: t.guess != nil or (t.question != nil and is_nil(t.reading))

  @typedoc """
  Something that the host has to do.
  """
  # Call the model, and stream back `Brief.spoke?`, `noted` and `thought` with this id. If there is an `exchange`,
  # also make a separate call at the same time that reads whether the reply is a yes, and report `read`.
  @type effect ::
          {:think, %{id: non_neg_integer(), prompt: Prompt.t(), exchange: Exchange.t() | nil}}
          # Make a separate model call that checks this reply for the agent's `:watch` facts. Run it at the same time
          # as everything else, and report `sensed`.
          | {:watch, %{id: non_neg_integer(), exchange: Exchange.t()}}
          # The check with this id takes too long, so the reply goes out without it. Its result still counts when it
          # arrives.
          | {:missed, non_neg_integer()}
          # Cancel this model call. Nothing more follows under its id.
          | {:forget, non_neg_integer()}
          # Say this next. More text may follow under the same id.
          | {:say, %{id: non_neg_integer(), text: String.t()}}
          # Nothing more follows under this id.
          | {:close, non_neg_integer()}
          # Stop talking at once, and report `cut` for what was playing.
          | :hush
          # Run the application code of this fact, and report `ran`.
          | {:run, %{id: non_neg_integer(), fact: String.t(), inputs: [Input.t()]}}
          # Send `tick` at this time. This replaces the previous alarm.
          | {:wake, Agent.time()}
          # Hand the conversation over to a person.
          | {:handoff, String.t()}
          # End the conversation once everything has been played. If it isn't over yet, there's still something to
          # check, so report `gone`.
          | :leave

  @doc """
  Whether the agent has to be silent, because the user is talking or has left.
  """
  @spec hushed?(State.t()) :: boolean()
  def hushed?(s), do: s.person or s.gone != nil

  @doc """
  Whether the user has said something since the question was asked. A model decides whether that was a
  yes.
  """
  @spec question_replied?(Question.t(), State.t()) :: boolean()
  def question_replied?(q, s), do: Enum.any?(s.talk, &turn_answers?(&1, q.turn))

  @doc """
  Whether the turn that tells the user about this is still being played.
  """
  @spec aside_telling?(Aside.t(), State.t()) :: boolean()
  def aside_telling?(x, s) do
    if x.turn do
      Enum.any?(s.talk, fn t -> t.id == x.turn and t.hearing == :saying end)
    else
      false
    end
  end

  @doc """
  Whether this is dealt with: the user has heard it, or the model chose not to mention it.
  """
  @spec aside_told?(Aside.t(), State.t()) :: boolean()
  def aside_told?(x, s), do: x.turn != nil and not aside_telling?(x, s)

  @doc """
  Whether the user has been told that `fact` failed for this `reason`. With `telling`, it's enough that it's
  being said right now.
  """
  @spec knows?(State.t(), String.t(), String.t(), boolean()) :: boolean()
  def knows?(s, fact, reason, telling) do
    if x =
         s.failures
         |> Enum.reverse()
         |> Enum.find(fn x -> x.fact == fact and x.reason == reason end) do
      Enum.any?(s.admitted, fn y ->
        y.run == x.id and
          (telling or not Enum.any?(s.talk, fn t -> t.id == y.turn and t.hearing == :saying end))
      end)
    else
      false
    end
  end

  @doc """
  Whether the application code gave the exact words in which the user is told about this failure.
  """
  @spec worded?(State.t(), String.t(), String.t()) :: boolean()
  def worded?(s, fact, reason) do
    if x =
         s.failures
         |> Enum.reverse()
         |> Enum.find(fn x -> x.fact == fact and x.reason == reason end) do
      x.worded
    else
      false
    end
  end

  @doc """
  The failure with which application code rejected the value of `fact`, unless a new value has been noted
  since.
  """
  @spec turned_down(State.t(), String.t()) :: Failure.t() | nil
  def turned_down(s, fact) do
    case Enum.find(s.known, &(&1.fact == fact)) do
      nil ->
        nil

      k ->
        if k.spent do
          s.failures
          |> Enum.reverse()
          |> Enum.find(fn x -> fact in x.stale and k.turn <= x.id end)
        end
    end
  end

  @doc """
  What is known about `fact` now. An entry stops counting when one of its inputs changes, and counts again
  when the old value comes back.
  """
  @spec look([Known.t()], String.t()) :: Known.t() | nil
  def look(known, fact) do
    case Enum.find(known, &(&1.fact == fact)) do
      nil ->
        nil

      k ->
        cond do
          k.inputs != [] -> Enum.find(counting(known), &(&1.fact == fact))
          k.spent -> nil
          true -> k
        end
    end
  end

  # Whether an entry counts, if `live` has everything that counts among its inputs.
  @spec known_counts?(Known.t(), [Known.t()]) :: boolean()
  defp known_counts?(k, live) do
    not k.spent and
      Enum.all?(k.inputs, fn i ->
        case Enum.find(live, &(&1.fact == i.fact)) do
          nil -> k.firm
          x -> x.value.data == i.value.data
        end
      end)
  end

  # The facts in the notebook, and which others in it each of them was made from. The oldest come first.
  @spec origins([Known.t()]) :: [Links.t()]
  defp origins(known) do
    known
    |> Enum.reverse()
    |> Enum.map(fn k ->
      inputs = if x = Enum.find(known, &(&1.fact == k.fact)), do: x.inputs, else: []

      %Links{
        name: k.fact,
        needs:
          inputs
          |> Enum.map(& &1.fact)
          |> Enum.filter(fn fact -> Enum.any?(known, &(&1.fact == fact)) end)
      }
    end)
  end

  # Adds the entry for `fact` to `live` if it counts.
  @spec add_live([Known.t()], [Known.t()], String.t()) :: [Known.t()]
  defp add_live(known, live, fact) do
    case Enum.find(known, &(&1.fact == fact)) do
      nil -> live
      k -> if known_counts?(k, live), do: [k | live], else: live
    end
  end

  # Checks all entries, given the ones that counted so far.
  @spec recount([Known.t()], [Known.t()]) :: [Known.t()]
  defp recount(known, live) do
    Enum.filter(
      known
      |> Enum.map(fn k -> Enum.find(known, &(&1.fact == k.fact)) end)
      |> Enum.reject(&is_nil/1),
      &known_counts?(&1, live)
    )
  end

  @doc """
  All entries that count. If entries were made from each other in a circle, there is no order, and they're
  checked as often as `alive` would do it.
  """
  @spec counting([Known.t()]) :: [Known.t()]
  def counting(known) do
    order = Order.web_order(origins(known))

    if order.left == [] do
      Enum.reduce(order.names, [], fn fact, live -> add_live(known, live, fact) end)
    else
      recount(known, Enum.reduce(known, [], fn _, live -> recount(known, live) end))
    end
  end

  @doc """
  What is known about `fact`, or `nil` if the user has left it out.
  """
  @spec stated([Known.t()], String.t()) :: Known.t() | nil
  def stated(known, fact) do
    case look(known, fact) do
      nil -> nil
      k -> if Agent.value_nothing?(k.value), do: nil, else: k
    end
  end

  # The language that the user speaks, or `nil` if that's the agent's first language.
  @spec agent_tongue(Agent.t(), [Known.t()]) :: Tongue.t() | nil
  defp agent_tongue(a, known) do
    if k = if(a.language, do: look(known, a.language)) do
      Enum.find(a.tongues, &(&1.language == k.value.data))
    end
  end

  @doc """
  That language as `Agent.rendering_pick` expects it.
  """
  @spec agent_spoken(Agent.t(), [Known.t()]) :: String.t() | nil
  def agent_spoken(a, known), do: if(t = agent_tongue(a, known), do: t.language)

  @doc """
  The agent in the language that the user speaks.
  """
  @spec agent_speaking(Agent.t(), [Known.t()]) :: Agent.t()
  def agent_speaking(a, known) do
    case agent_tongue(a, known) do
      nil -> a
      t -> Agent.in_tongue(a, t)
    end
  end

  @doc """
  Stores an entry and removes the old one for the same fact.
  """
  @spec learn([Known.t()], Known.t()) :: [Known.t()]
  def learn(known, k), do: [k | Enum.filter(known, &(&1.fact != k.fact))]

  @spec forget([Known.t()], [String.t()]) :: [Known.t()]
  def forget(known, facts), do: Enum.reject(known, &(&1.fact in facts))

  @doc """
  Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
  were based on.
  """
  @spec retire([Known.t()], [String.t()]) :: [Known.t()]
  def retire(known, facts) do
    Enum.map(known, fn k -> if k.fact in facts, do: %{k | spent: true}, else: k end)
  end

  @doc """
  Whether all inputs are still known with the same values.
  """
  @spec current?([Input.t()], [Known.t()]) :: boolean()
  def current?(inputs, known) do
    if inputs == [] do
      true
    else
      live = counting(known)

      Enum.all?(inputs, fn i ->
        case Enum.find(live, &(&1.fact == i.fact)) do
          nil -> false
          k -> k.value.data == i.value.data
        end
      end)
    end
  end

  @doc """
  Whether none of the inputs has another value now. Inputs that are no longer known don't matter.
  """
  @spec undisturbed?([Input.t()], [Known.t()]) :: boolean()
  def undisturbed?(inputs, known) do
    Enum.all?(inputs, fn i ->
      case look(known, i.fact) do
        nil -> true
        k -> k.value.data == i.value.data
      end
    end)
  end

  @doc """
  The facts whose values a line mentions.
  """
  @spec line_facts(Agent.line()) :: [String.t()]
  def line_facts(line) do
    Enum.flat_map(line, fn
      {:value, facts} -> facts
      {:words, _} -> []
    end)
  end

  # The facts whose values are mentioned in the question of a `confirm` fact.
  @spec fact_named(Fact.t()) :: [String.t()]
  defp fact_named(f) do
    case f.how do
      {:confirm, %{line: line}} -> line_facts(line)
      _ -> []
    end
  end

  @doc """
  Whether a value that the question mentions has changed since, so that a yes to it no longer counts.
  """
  @spec question_outdated?(Agent.t(), Question.t(), [Known.t()]) :: boolean()
  def question_outdated?(a, q, known) do
    named = if f = Agent.find(a, q.fact), do: fact_named(f), else: []
    not undisturbed?(Enum.filter(q.inputs, &(&1.fact in named)), known)
  end

  @doc """
  Whether something that the known value depends on has changed, so that the user has to give an answer
  again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
  item on it.
  """
  @spec fact_lapsed?(Fact.t(), [Known.t()]) :: boolean()
  def fact_lapsed?(f, known) do
    case Enum.find(known, &(&1.fact == f.name)) do
      nil -> false
      k -> not current?(Enum.reject(k.inputs, &Agent.fact_picks_from?(f, &1.fact)), known)
    end
  end

  @doc """
  Whether an act has already used this value, or the value is out of date because of an act. If the user
  asked for two things at once, their words still count for the other one.
  """
  @spec fact_used?(Fact.t(), Value.t(), State.t()) :: boolean()
  def fact_used?(f, value, s) do
    Enum.any?(s.deeds, fn d ->
      Enum.any?(d.inputs, fn i -> i.fact == f.name and i.value.data == value.data end)
    end) or
      Enum.any?(s.known, fn k -> k.fact == f.name and k.spent and k.value.data == value.data end)
  end

  @doc """
  Whether anything the user has said so far can count for `fact`, and not only their last words. Older words
  don't count if an act has been done with a value for it, because they may have been about that act. They also
  don't count if the old value expires or no longer counts, because `Step.keep_said` wouldn't accept them.
  """
  @spec recalls?(Agent.t(), State.t(), String.t()) :: boolean()
  def recalls?(a, s, fact) do
    (f = Agent.find(a, fact)) != nil and (is_nil(f.lasts) and not fact_lapsed?(f, s.known)) and
      not Enum.any?(s.deeds, &Agent.leads?(a, Agent.depth(a), &1.fact, fact)) and
      not Enum.any?(s.known, fn k -> k.fact == fact and k.spent end)
  end

  @spec need_holds?(Need.t(), [Known.t()]) :: boolean()
  def need_holds?(n, known) do
    case look(known, n.fact) do
      nil -> false
      k -> Agent.trust_covers?(k.trust, n.trust) and Agent.test_passes?(n.test, k.value)
    end
  end

  @doc """
  Whether everything `f` needs is known, trusted enough, and passes its tests.
  """
  @spec fact_ready?(Fact.t(), [Known.t()]) :: boolean()
  def fact_ready?(f, known) do
    if Agent.fact_all_needs(f) == [] do
      true
    else
      live = counting(known)

      Enum.all?(Agent.fact_all_needs(f), fn group ->
        Enum.any?(group, fn way -> Enum.all?(way, &need_holds_in?(&1, live)) end)
      end)
    end
  end

  @doc """
  `State.need_holds?`, if `live` has everything that is known now.
  """
  @spec need_holds_in?(Need.t(), [Known.t()]) :: boolean()
  def need_holds_in?(n, live) do
    case Enum.find(live, &(&1.fact == n.fact)) do
      nil -> false
      k -> Agent.trust_covers?(k.trust, n.trust) and Agent.test_passes?(n.test, k.value)
    end
  end

  # Removes repeated facts and keeps the first of each.
  @spec distinct([Input.t()]) :: [Input.t()]
  defp distinct(inputs) do
    Enum.reduce(inputs, [], fn i, all ->
      if Enum.any?(all, &(&1.fact == i.fact)), do: all, else: all ++ [i]
    end)
  end

  @doc """
  The values that meet the needs of `f`. This is what the value of `f` will be made from. Ways that aren't
  met as a whole are left out.
  """
  @spec fact_gather(Fact.t(), [Known.t()]) :: [Input.t()]
  def fact_gather(f, known) do
    if Agent.fact_all_needs(f) == [] do
      []
    else
      live = counting(known)

      distinct(
        Enum.flat_map(Agent.fact_all_needs(f), fn group ->
          group
          |> Enum.filter(fn way -> Enum.all?(way, &need_holds_in?(&1, live)) end)
          |> Enum.flat_map(fn way ->
            way
            |> Enum.map(fn n ->
              if k = Enum.find(live, &(&1.fact == n.fact)) do
                %Input{fact: k.fact, value: k.value, trust: k.trust}
              end
            end)
            |> Enum.reject(&is_nil/1)
          end)
        end)
      )
    end
  end

  @doc """
  Whether `inputs` alone meet this need.
  """
  @spec need_met_by?(Need.t(), [Input.t()]) :: boolean()
  def need_met_by?(n, inputs) do
    Enum.any?(inputs, fn i ->
      i.fact == n.fact and Agent.trust_covers?(i.trust, n.trust) and
        Agent.test_passes?(n.test, i.value)
    end)
  end

  @doc """
  Whether `inputs` alone meet everything `f` needs.
  """
  @spec fact_met_by?(Fact.t(), [Input.t()]) :: boolean()
  def fact_met_by?(f, inputs) do
    Enum.all?(Agent.fact_all_needs(f), fn group ->
      Enum.any?(group, fn way -> Enum.all?(way, &need_met_by?(&1, inputs)) end)
    end)
  end

  @doc """
  If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
  meet a need may have been met since the question was asked.
  """
  @spec agreed(Agent.t(), [Known.t()], [Input.t()]) :: [Input.t()]
  def agreed(a, known, inputs) do
    yeses = Enum.filter(inputs, &Agent.confirm?(a, &1.fact))

    Enum.filter(inputs, fn i ->
      Enum.all?(yeses, fn yes ->
        yes.fact == i.fact or
          Enum.any?(if(k = look(known, yes.fact), do: k.inputs, else: []), &(&1.fact == i.fact))
      end)
    end)
  end

  @doc """
  Traces `inputs` back to what the user, the application or the model gave. `fuel` limits the depth.
  """
  @spec roots_of(Agent.t(), [Known.t()], non_neg_integer(), [Input.t()]) :: [Input.t()]
  def roots_of(a, known, fuel, inputs) do
    if fuel == 0 do
      []
    else
      order = Order.web_order(origins(known))
      live = counting(known)

      if order.left == [] and length(order.names) < fuel do
        roots_among(
          a,
          Enum.reduce(order.names, [], fn fact, found -> add_roots(a, live, found, fact) end),
          inputs
        )
      else
        roots_among(a, roots_within(a, live, max(fuel - 1, 0)), inputs)
      end
    end
  end

  # What `State.roots_of` gives for these inputs if `found` has what it gives for the inputs of each of them.
  @spec roots_among(Agent.t(), [{String.t(), [Input.t()]}], [Input.t()]) :: [Input.t()]
  defp roots_among(a, found, inputs) do
    distinct(
      Enum.flat_map(inputs, fn i ->
        if(
          (f = Agent.find(a, i.fact)) != nil and (Agent.fact_open?(f) or Agent.fact_supplied?(f)),
          do: [i],
          else: []
        ) ++ if x = Enum.find(found, &(elem(&1, 0) == i.fact)), do: elem(x, 1), else: []
      end)
    )
  end

  @spec add_roots(Agent.t(), [Known.t()], [{String.t(), [Input.t()]}], String.t()) :: [
          {String.t(), [Input.t()]}
        ]
  defp add_roots(a, live, found, fact) do
    [
      {fact,
       roots_among(a, found, if(k = Enum.find(live, &(&1.fact == fact)), do: k.inputs, else: []))}
      | found
    ]
  end

  # The roots of everything in `live`, if entries were made from each other in a circle.
  @spec roots_within(Agent.t(), [Known.t()], non_neg_integer()) :: [{String.t(), [Input.t()]}]
  defp roots_within(_a, _live, 0), do: []

  defp roots_within(a, live, fuel) do
    found = roots_within(a, live, fuel - 1)
    Enum.map(live, fn k -> {k.fact, roots_among(a, found, k.inputs)} end)
  end

  @spec piece_fill(Agent.piece(), String.t() | nil, [Input.t()]) :: String.t()
  defp piece_fill({:words, text}, _tongue, _inputs), do: text

  defp piece_fill({:value, facts}, tongue, inputs) do
    texts =
      facts
      |> Enum.map(fn fact ->
        if i = Enum.find(inputs, &(&1.fact == fact)), do: Agent.value_text_in(i.value, tongue)
      end)
      |> Enum.reject(&is_nil/1)

    if texts == [], do: "…", else: Enum.join(texts, ", ")
  end

  @doc """
  The text of a line with its values filled in. `tongue` is the language of the line.
  """
  @spec fill(String.t() | nil, Agent.line(), [Input.t()]) :: String.t()
  def fill(tongue, line, inputs) do
    Enum.reduce(line, "", fn piece, text -> "#{text}#{piece_fill(piece, tongue, inputs)}" end)
  end

  @doc """
  The line up to and including its last value, or the whole line if it has none. People often start to
  answer before the rest of the line is over.
  """
  @spec gist(Agent.line()) :: Agent.line()
  def gist(line) do
    split =
      Enum.reduce(line, %Split{}, fn piece, s ->
        seen = s.seen ++ [piece]

        case piece do
          {:words, _} -> %{s | seen: seen}
          {:value, _} -> %Split{seen: seen, kept: seen}
        end
      end)

    if split.kept == [], do: line, else: split.kept
  end

  @doc """
  Whether the user has said these words, in this order, since turn `first`. The words may be spread over
  several of their turns. This is how the engine checks the quotes in the model's notes.
  """
  @spec quoted?([Turn.t()], non_neg_integer(), String.t()) :: boolean()
  def quoted?(talk, first, quote) do
    theirs = Enum.filter(talk, fn t -> t.who == :person and first <= t.id and t.plain != "" end)

    quote != "" and
      Prelude.has?(" " <> Enum.map_join(theirs, " ", & &1.plain) <> " ", " #{quote} ")
  end

  @doc """
  Whether the user said this for `fact` only before application code rejected the same value.
  """
  @spec said_before?(State.t(), String.t(), Value.t(), String.t()) :: boolean()
  def said_before?(s, fact, value, quote) do
    case turned_down(s, fact) do
      nil ->
        false

      x ->
        Enum.any?(s.known, fn k -> k.fact == fact and k.value.data == value.data end) and
          quoted?(s.talk, 0, quote) and not quoted?(s.talk, x.id, quote)
    end
  end
end
