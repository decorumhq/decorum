# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Admission
alias DecorumAI.Core.Agent
alias DecorumAI.Core.Aside
alias DecorumAI.Core.Brief
alias DecorumAI.Core.Deed
alias DecorumAI.Core.Exchange
alias DecorumAI.Core.Fact
alias DecorumAI.Core.Failure
alias DecorumAI.Core.Input
alias DecorumAI.Core.Item
alias DecorumAI.Core.Known
alias DecorumAI.Core.Lookout
alias DecorumAI.Core.Note
alias DecorumAI.Core.Notes
alias DecorumAI.Core.Omission
alias DecorumAI.Core.Plan
alias DecorumAI.Core.Question
alias DecorumAI.Core.Repeat
alias DecorumAI.Core.Run
alias DecorumAI.Core.State
alias DecorumAI.Core.Suppose
alias DecorumAI.Core.Thought
alias DecorumAI.Core.Turn
alias DecorumAI.Core.Value
alias DecorumAI.Core.Work
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Step do
  @moduledoc """
  # The engine

  `Step.step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
  state lists what the host has to do. The host is the code around the core, such as
  `adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
  the results as more events. `Step.step` itself is a pure function.

  Every step has three parts:

  1. `Step.absorb` writes down what has happened: what was said, heard, noted or returned.
  2. `Step.drive` does everything that doesn't need a model.
  3. `Step.rest` calls the model if there is still something to say, or waits.

  Application code is only started in `Step.launch`, exact words are only said in `Step.utter`, and the words of the model
  are only passed on in `Step.voice`. That makes it possible to prove something about them.
  """

  @typedoc """
  What application code returned.
  """
  @type outcome ::
          {:ok, Value.t()}
          # A clear no: not found, not allowed, not available. The user is told `Step.tell` in exactly these words,
          # unless it's empty. The facts in `stale` are out of date, like the list of free tables when one was just
          # taken. With `Step.free?`, this doesn't count as an attempt.
          | {:no, %{reason: String.t(), tell: String.t(), stale: [String.t()], free: boolean()}}
          # It threw an error, or never returned.
          | {:broke, String.t()}

  @type event ::
          :begin
          # The user started to talk.
          | :speaking
          # The user has probably finished. This is what they've said so far.
          | {:maybe, %{text: String.t(), plain: String.t()}}
          # The user has finished. `plain` is `text` in lower case and without punctuation. It's empty if there was
          # only noise. `seen` is the last turn that the user had seen when they started, if the host knows.
          | {:said, %{text: String.t(), plain: String.t(), seen: non_neg_integer() | nil}}
          # The user pressed a button to answer the question in turn `turn`.
          | {:pressed, %{yes: boolean(), turn: non_neg_integer()}}
          # Everything that there is of this turn so far has been played or shown.
          | {:heard, non_neg_integer()}
          # This turn was interrupted. `text` is what the user heard of it.
          | {:cut, %{id: non_neg_integer(), text: String.t()}}
          # The next words of the model.
          | {:spoke, %{call: non_neg_integer(), text: String.t()}}
          # How the reply to the question of this call was read.
          | {:read, %{call: non_neg_integer(), reading: State.reading()}}
          | {:noted, %{call: non_neg_integer(), notes: Notes.t()}}
          # The check for `Step.watch` facts is done, and this is what it found.
          | {:sensed, %{lookout: non_neg_integer(), found: [Note.t()]}}
          # The model call is over.
          | {:thought, non_neg_integer()}
          # The model call failed. If the model `declined` to answer, there is no point in asking the same thing
          # again.
          | {:lost, %{call: non_neg_integer(), declined: boolean()}}
          | {:ran, %{run: non_neg_integer(), outcome: outcome()}}
          # The application supplies the value of a `given` fact, or takes it back.
          | {:told, %{fact: String.t(), value: Value.t() | nil}}
          # The application ends the conversation with these words.
          | {:finish, String.t()}
          # The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
          # seconds. With `at_once` it stops right away, and only application code that is already running may finish.
          | {:gone, boolean()}
          # The conversation continues after the engine wasn't running for a while. The time limits of everything
          # that was running start again, and the model is called again.
          | :resumed
          | :tick

  @doc """
  Whether something the agent says is still being played.
  """
  @spec audible?(State.t()) :: boolean()
  def audible?(s), do: Enum.any?(s.talk, &(&1.hearing == :saying))

  # Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
  # counts, and the engine asks again without waiting for an answer.
  @spec asking?(Agent.t(), State.t()) :: boolean()
  defp asking?(a, s) do
    (s.question != nil and not State.question_outdated?(a, s.question, s.known)) or
      Enum.any?(s.talk, fn t ->
        t.hearing == :saying and (t.line != nil and Agent.confirm?(a, t.line))
      end)
  end

  # Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
  # the question needs a button, it's the agent's turn.
  @spec awaiting?(Agent.t(), State.t()) :: boolean()
  defp awaiting?(a, s) do
    asking?(a, s) and not (s.question != nil and State.question_replied?(s.question, s))
  end

  # Says exact words. Does nothing while the user is talking or after they've left. An open question is
  # closed, because a "yes" could now be meant for these words.
  @spec utter(Turn.t(), State.t()) :: State.t()
  defp utter(t, s) do
    if State.hushed?(s) or t.text == "" do
      s
    else
      %{
        s
        | talk: s.talk ++ [%{t | id: s.next_id, who: :agent, hearing: :saying}],
          question: nil,
          owed: nil,
          unanswered: false,
          quiet: nil,
          next_id: s.next_id + 1,
          out: s.out ++ [{:say, %{id: s.next_id, text: t.text}}, {:close, s.next_id}]
      }
    end
  end

  # Says the `fallback`, so that the user isn't left in silence when there is no answer.
  @spec apologize(Agent.t(), State.t()) :: State.t()
  defp apologize(a, s) do
    src = utter(%Turn{text: State.agent_speaking(a, s.known).fallback}, s)
    %{src | unanswered: false, vain: false}
  end

  # Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
  # has said something since the model's last words, such as a filler, the model's turn moves behind that, because
  # `talk` is in the order in which things are played.
  @spec voice(non_neg_integer(), String.t(), State.t()) :: State.t()
  defp voice(id, text, s) do
    if State.hushed?(s) or text == "" do
      s
    else
      before = if t = Enum.find(s.talk, &State.turn_of?(&1, id)), do: t.text, else: ""

      %{
        s
        | talk:
            Enum.reject(s.talk, &State.turn_of?(&1, id)) ++
              [%Turn{id: id, text: "#{before}#{text}", hearing: :saying, own: true}],
          question: nil,
          owed: nil,
          unanswered: false,
          vain: false,
          quiet: nil,
          out: s.out ++ [{:say, %{id: id, text: text}}]
      }
    end
  end

  # Whether the user's words are still being checked for `Step.watch` facts, and the check hasn't taken too long
  # yet. While this is true, no answer goes out.
  @spec watching?(State.t()) :: boolean()
  defp watching?(s), do: Enum.any?(s.lookouts, &(not &1.late))

  # Cancels the model call. `news` is set, so that the model is called again, if the call hadn't written its note
  # yet, if the note is still held back, or if the model was told something that the user has to hear.
  @spec abandon(State.t()) :: State.t()
  defp abandon(s) do
    case s.thought do
      nil ->
        s

      t ->
        %{
          s
          | thought: nil,
            news:
              s.news or
                (not t.mending and (not t.noted or State.thought_held?(t) or watching?(s))) or
                t.due,
            due: s.due or t.due,
            out: s.out ++ [{:forget, t.id}]
        }
    end
  end

  # If the reply to a question is still being read, opens that question again, even if something else has been
  # said since.
  @spec reopen(State.t()) :: State.t()
  defp reopen(s) do
    case if s.thought, do: s.thought.question do
      nil -> s
      q -> %{s | question: q}
    end
  end

  # Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
  # and the question that they may have answered is open again. If the call asked whether the user really wants to
  # leave, the next one asks that again.
  @spec drop_thought(State.t()) :: State.t()
  defp drop_thought(s) do
    left =
      if s.thought do
        s.thought.parting and
          (not s.thought.noted or State.thought_held?(s.thought) or watching?(s))
      else
        false
      end

    s = abandon(reopen(s))
    if left, do: %{s | refused: s.refused ++ [Brief.too_early()]}, else: s
  end

  # Hands the conversation over to a person, unless the user has already left.
  @spec hand_off(String.t(), State.t()) :: State.t()
  defp hand_off(reason, s) do
    if s.gone do
      s
    else
      s = abandon(s)
      %{s | over: true, out: s.out ++ [{:handoff, reason}]}
    end
  end

  @spec refuse(String.t(), State.t()) :: State.t()
  defp refuse(why, s), do: %{s | refused: s.refused ++ [why]}

  # The user agreed to exactly the values in `q`. If one of them has another value now, the yes doesn't count
  # and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
  # result is the same.
  @spec grant(Agent.t(), Agent.time(), Agent.trust(), Question.t(), State.t()) :: State.t()
  defp grant(a, now, trust, q, s) do
    s = %{
      s
      | question: nil,
        asked: Enum.filter(s.asked, &(&1.fact != q.fact)),
        agreed: q.fact,
        vain: true
    }

    case Agent.find(a, q.fact) do
      nil ->
        s

      f ->
        if Agent.fact_confirms?(f) and State.undisturbed?(q.inputs, s.known) do
          %{
            s
            | known:
                State.learn(s.known, %Known{
                  fact: f.name,
                  value: %Value{data: "true", text: "yes"},
                  trust: trust,
                  inputs: q.inputs,
                  since: now
                })
          }
        else
          s
        end
    end
  end

  # Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
  # them.
  @spec shelve(Agent.t(), State.t()) :: State.t()
  defp shelve(a, s), do: %{s | wants: Enum.filter(s.wants, &(Plan.refused(a, s, &1) == []))}

  # Calls `Step.shelve` once the user's last words have been understood. Before that it's too early: the words may
  # contain the yes, or other values that make it a new question.
  @spec give_up(Agent.t(), State.t()) :: State.t()
  defp give_up(a, s), do: if(s.unread, do: s, else: shelve(a, s))

  @spec decline(Question.t(), State.t()) :: State.t()
  defp decline(q, s), do: %{s | question: nil, declined: s.declined ++ [q]}

  # Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
  # again later.
  @spec judge(Agent.t(), Agent.time(), Question.t(), State.reading(), State.t()) :: State.t()
  defp judge(a, now, q, :yes, s), do: grant(a, now, :heard, q, s)
  defp judge(_a, _now, q, :no, s), do: decline(q, s)
  defp judge(_a, _now, _q, :other, s), do: %{s | question: nil}

  # The user gave the same value again after something had failed with it, so it may be tried once more. It's
  # not enough if the model notes the same value again by itself, because that could go on forever.
  @spec insist(String.t(), State.t()) :: State.t()
  defp insist(fact, s) do
    %{
      s
      | failures:
          Enum.map(s.failures, fn x ->
            if x.id < s.latest and Enum.any?(x.inputs, &(&1.fact == fact)) do
              %{x | again: true}
            else
              x
            end
          end)
    }
  end

  # Application code had rejected the value of `fact`, and the user has given one again. It's tried again even
  # if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
  # values that the model worked out by itself.
  @spec offer(String.t(), Agent.trust(), State.t()) :: State.t()
  defp offer(fact, trust, s) do
    %{
      s
      | failures:
          Enum.map(s.failures, fn x ->
            if trust == :heard and fact in x.stale, do: %{x | again: true}, else: x
          end)
    }
  end

  # The user has given another value for `fact`, so the questions about the old one are forgotten, including a
  # no to them. If the user goes back to the old value, they're asked again.
  @spec reconsider(String.t(), State.t()) :: State.t()
  defp reconsider(fact, s) do
    %{
      s
      | asked: Enum.reject(s.asked, &State.question_about?(&1, fact)),
        declined: Enum.reject(s.declined, &State.question_about?(&1, fact))
    }
  end

  # The user has just named something else for `f`, but it's too early to note that. The old value is marked
  # as out of date, so that it doesn't count again later, even if everything it was based on comes back the
  # same.
  @spec supplant(Fact.t(), String.t(), State.t()) :: State.t()
  defp supplant(f, text, s) do
    if Enum.any?(s.known, fn k -> k.fact == f.name and not Agent.value_reads?(k.value, text) end) do
      %{s | known: State.retire(s.known, [f.name])}
    else
      s
    end
  end

  # The user wants this tried once more with the same values.
  @spec retry(Agent.t(), String.t(), State.t()) :: State.t()
  defp retry(a, want, s) do
    stopped =
      Plan.plan(a, s, want)
      |> Enum.map(fn
        {:fix, %{fact: fact}} -> fact
        _t -> nil
      end)
      |> Enum.reject(&is_nil/1)

    %{
      s
      | failures:
          Enum.map(s.failures, fn x2 ->
            if x2.id < s.latest and x2.fact in stopped, do: %{x2 | again: true}, else: x2
          end)
    }
  end

  # Stores what the model noted. Only `fresh` words can change something that is already known.
  @spec keep(Agent.time(), Fact.t(), Value.t(), Agent.trust(), boolean(), State.t()) :: State.t()
  defp keep(now, f, value, trust, fresh, s) do
    old = State.stated(s.known, f.name)

    cond do
      old != nil and old.value.data == value.data ->
        if fresh, do: insist(f.name, s), else: s

      old != nil and not fresh ->
        refuse(
          "That is too old to change #{f.name}. Quote what they have said since, or ask them.",
          s
        )

      State.fact_ready?(f, s.known) ->
        s = %{
          s
          | known:
              State.learn(s.known, %Known{
                fact: f.name,
                value: value,
                trust: trust,
                inputs: State.fact_gather(f, s.known),
                since: now,
                turn: s.next_id
              })
        }

        if fresh, do: reconsider(f.name, offer(f.name, trust, s)), else: s

      true ->
        refuse(
          "It is too early for #{f.name}.",
          if(fresh, do: supplant(f, value.text, s), else: s)
        )
    end
  end

  # The first turn whose words can count for `value`. This is normally the user's latest turn. If the value
  # replaces another one, it can be any turn after the old one was noted, because the model often asks back before
  # it notes a correction.
  @spec fresh_from(Fact.t(), Value.t(), State.t()) :: non_neg_integer()
  defp fresh_from(f, value, s) do
    case State.stated(s.known, f.name) do
      nil -> s.latest
      k -> if k.value.data == value.data, do: s.latest, else: min(s.latest, k.turn)
    end
  end

  # Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
  # `Step.fresh_from` on, or in any turn if `old` words are accepted. If the value is already known, a wrong quote is
  # ignored.
  @spec keep_said(Agent.time(), Fact.t(), Value.t(), String.t(), boolean(), State.t()) ::
          State.t()
  defp keep_said(now, f, value, quote, old, s) do
    fresh = State.quoted?(s.talk, fresh_from(f, value, s), quote)

    cond do
      State.said_before?(s, f.name, value, quote) ->
        refuse(~s("#{quote}" is too old for #{f.name}. They have to say it again.), s)

      fresh or (old and State.quoted?(s.talk, 0, quote)) ->
        keep(now, f, value, :heard, fresh, s)

      (k = State.look(s.known, f.name)) != nil and k.value.data == value.data ->
        s

      State.quoted?(s.talk, 0, quote) ->
        refuse(~s("#{quote}" is too old for #{f.name}. They have to say it again.), s)

      quote == "" ->
        refuse("The quote for #{f.name} is missing. Copy what they said for it.", s)

      true ->
        refuse(~s(They did not say "#{quote}" for #{f.name}.), s)
    end
  end

  # Whether older words can count for `value`. They can't if the fact expires, if the value has been used
  # already, or if the last answer belonged to something that has changed: another problem needs another
  # solution.
  @spec old_will_do?(Fact.t(), Value.t(), State.t()) :: boolean()
  defp old_will_do?(f, value, s) do
    is_nil(f.lasts) and not State.fact_lapsed?(f, s.known) and not State.fact_used?(f, value, s)
  end

  @spec take_note(Agent.time(), Fact.t(), Note.t(), State.t()) :: State.t()
  defp take_note(now, f, n, s) do
    case f.how do
      :infer ->
        src = n.value
        value = %{src | items: []}
        keep(now, f, value, :assumed, true, s)

      :ask ->
        src = n.value
        value = %{src | items: []}
        keep_said(now, f, value, n.quote, old_will_do?(f, n.value, s), s)

      {:pick, list} ->
        case State.look(s.known, list) do
          nil ->
            first =
              if k = Enum.find(s.known, &(&1.fact == f.name)),
                do: min(s.latest, k.turn),
                else: s.latest

            if State.quoted?(s.talk, first, n.quote), do: supplant(f, n.value.text, s), else: s

          k ->
            case Enum.find(k.value.items, &(&1.text == n.value.text)) do
              nil ->
                refuse(
                  "#{n.value.text} is not how a choice for #{f.name}" <>
                    " is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are.",
                  s
                )

              item ->
                keep_said(
                  now,
                  f,
                  Agent.item_value(item),
                  n.quote,
                  old_will_do?(f, Agent.item_value(item), s),
                  s
                )
            end
        end

      _ ->
        refuse("You cannot note #{f.name}.", s)
    end
  end

  # Takes one of the notes. If it's rejected, but the model has `asked` the user for the same fact in this
  # answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
  # second time.
  @spec take_one(Agent.time(), [String.t()], Fact.t(), Note.t(), State.t()) :: State.t()
  defp take_one(now, asked, f, n, s) do
    next = take_note(now, f, n, s)
    if f.name in asked, do: %{next | refused: s.refused}, else: next
  end

  # Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
  # them.
  @spec take_all(Agent.t(), Agent.time(), [Note.t()], [String.t()], State.t()) :: State.t()
  defp take_all(a, now, notes, asked, s) do
    Enum.reduce(a.facts, s, fn f, s2 ->
      case Enum.find(notes, &(&1.fact == f.name)) do
        nil -> s2
        n -> take_one(now, asked, f, n, s2)
      end
    end)
  end

  # Stores a blank value for something that the user leaves out. If they say it after all, the new value
  # replaces the blank, and whatever was made without it is out of date.
  @spec skip(Agent.t(), Agent.time(), Fact.t(), State.t()) :: State.t()
  defp skip(a, now, f, s) do
    case Agent.blank(a, f) do
      nil ->
        s

      value2 ->
        if State.fact_ready?(f, s.known) do
          %{
            s
            | known:
                State.learn(s.known, %Known{
                  fact: f.name,
                  value: value2,
                  trust: :heard,
                  inputs: State.fact_gather(f, s.known),
                  since: now
                })
          }
        else
          s
        end
    end
  end

  # Starts application code. This is the only place that does. The inputs have to meet every need by
  # themselves. Acts with `away` aren't started once the user has left.
  @spec launch(Agent.t(), Agent.time(), Fact.t(), [Known.t()], boolean(), State.t()) :: State.t()
  defp launch(a, now, f, known, aside, s) do
    inputs = State.agreed(a, known, State.fact_gather(f, known))

    if not State.fact_met_by?(f, inputs) or (Agent.fact_away?(f) and s.gone != nil) do
      s
    else
      %{
        s
        | known:
            if(Agent.fact_acts?(f),
              do: State.forget(s.known, for(i <- inputs, Agent.confirm?(a, i.fact), do: i.fact)),
              else: s.known
            ),
          runs:
            s.runs ++
              [
                %Run{
                  id: s.next_id,
                  fact: f.name,
                  inputs: inputs,
                  roots: State.roots_of(a, known, Agent.depth(a), inputs),
                  since: now,
                  aside: aside
                }
              ],
          news: s.news and (not Agent.fact_acts?(f) or f.name in a.always),
          vain:
            s.vain and
              not (Agent.fact_acts?(f) and Enum.any?(inputs, &Agent.confirm?(a, &1.fact))),
          next_id: s.next_id + 1,
          out: s.out ++ [{:run, %{id: s.next_id, fact: f.name, inputs: inputs}}]
      }
    end
  end

  # Says the `wait` line of this run.
  @spec tell_wait(Agent.t(), Run.t(), State.t()) :: State.t()
  defp tell_wait(a, r, s) do
    case if f = Agent.find(State.agent_speaking(a, s.known), r.fact), do: Agent.fact_work(f) do
      nil ->
        s

      w ->
        s = utter(%Turn{text: State.fill(State.agent_spoken(a, s.known), w.wait, r.inputs)}, s)
        %{s | runs: Enum.map(s.runs, fn x -> if x.id == r.id, do: %{x | told: true}, else: x end)}
    end
  end

  # Whether nothing has been said since the user spoke.
  @spec silent?(State.t()) :: boolean()
  defp silent?(s), do: if(t = List.last(s.talk), do: t.who == :person, else: false)

  # Starts application code. For an act, the `wait` line is said right away if nothing else has been said
  # since the user spoke, because they have just told the agent to do it. An act with `away` is always announced,
  # so that nobody is taken out of the conversation without a word.
  @spec start(Agent.t(), Agent.time(), Fact.t(), State.t()) :: State.t()
  defp start(a, now, f, s) do
    s = launch(a, now, f, s.known, false, s)

    case List.last(s.runs) do
      nil ->
        s

      r ->
        if Agent.fact_acts?(f) and (silent?(s) or Agent.fact_away?(f)) and r.fact == f.name do
          tell_wait(a, r, s)
        else
          s
        end
    end
  end

  # Whether the same what-if has been tried since the user last spoke, or is running right now.
  @spec tried?(Fact.t(), [Input.t()], State.t()) :: boolean()
  defp tried?(f, inputs, s) do
    Enum.any?(s.asides, fn x -> x.fact == f.name and x.inputs == inputs end) or
      Enum.any?(s.runs, fn r ->
        r.aside and not r.late and r.fact == f.name and r.inputs == inputs
      end)
  end

  # Skips what the user leaves out for `name`, so that a what-if about it can do without it too.
  @spec skip_all(Agent.t(), Agent.time(), String.t(), State.t()) :: State.t()
  defp skip_all(a, now, name, s) do
    Enum.reduce(Plan.plan(a, s, name), s, fn t, s2 ->
      case t do
        {:skip, fact} -> if f = Agent.find(a, fact), do: skip(a, now, f, s2), else: s2
        _ -> s2
      end
    end)
  end

  # Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
  # anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
  # the model knew whether it works.
  @spec suppose(Agent.t(), Agent.time(), State.t(), Suppose.t()) :: State.t()
  defp suppose(a, now, s, x) do
    case Agent.find(a, x.fact) do
      nil ->
        refuse("There is no #{x.fact}.", s)

      f ->
        case Agent.fact_work(f) do
          nil ->
            refuse("Only a lookup can be tried out, not #{f.name}.", s)

          w ->
            s = skip_all(a, now, f.name, s)

            cond do
              w.act or f.secret or not w.what_if ->
                refuse("#{f.name} cannot be tried out.", s)

              Plan.work_limit_of_tries(w) <= Plan.attempts(f, w, true, s) ->
                refuse("#{f.name} has been tried too often.", s)

              true ->
                supposed = take_all(a, now, x.given, [], %{s | latest: 0, refused: []})
                other = supposed.known

                cond do
                  supposed.refused != [] -> %{s | refused: s.refused ++ supposed.refused}
                  tried?(f, State.agreed(a, other, State.fact_gather(f, other)), s) -> s
                  State.fact_ready?(f, other) -> launch(a, now, f, other, true, s)
                  true -> refuse("There is not enough to look up #{f.name} yet.", s)
                end
            end
        end
    end
  end

  @type move ::
          {:start, String.t()}
          | {:tell, String.t()}
          # Continue without this fact.
          | {:skip, String.t()}
          # Tell the user about a result.
          | {:report, Turn.t()}
          # Remove this request, because it's done.
          | {:close, String.t()}

  @doc """
  Whether the model isn't in the middle of an answer: no words are held back, and no more are coming.
  """
  @spec settled?(State.t()) :: boolean()
  def settled?(s) do
    not watching?(s) and
      (s.thought == nil or
         (not State.thought_held?(s.thought) and (s.thought.noted or s.thought.muted)))
  end

  @doc """
  Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
  help then, so the engine waits until the user says something.
  """
  @spec unheard?(State.t()) :: boolean()
  def unheard?(s), do: 3 <= s.missed

  # Whether the engine can say something or start an act now. Once the user has left, it only has to wait
  # until the model is done and their reply to a question has been read.
  @spec free?(Agent.t(), State.t()) :: boolean()
  defp free?(a, s) do
    not s.person and settled?(s) and
      if s.gone, do: is_nil(Brief.answered(a, s)), else: not asking?(a, s) and not unheard?(s)
  end

  # Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
  # wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
  # at once tend to answer only one.
  @spec untimely?(State.t()) :: boolean()
  defp untimely?(s) do
    s.due or (s.thought != nil and s.thought.due) or s.patient or s.leaving or
      Enum.any?(s.recheck, &State.current?([&1], s.known)) or
      Enum.any?(s.sought, &is_nil(State.look(s.known, &1))) or
      Enum.any?(s.runs, fn r -> r.aside and not r.late end)
  end

  # Whether an act is running that will put out of date what this question is about. The question has to wait
  # for it. The engine doesn't wait for acts that have a longer `limit` than usual.
  @spec unsettled?(Agent.t(), String.t(), State.t()) :: boolean()
  defp unsettled?(a, fact, s) do
    Enum.any?(s.runs, fn r ->
      not r.late and r.fact not in a.always and
        ((w = if(f = Agent.find(a, r.fact), do: Agent.fact_work(f))) != nil and
           (w.act and (w.limit || a.pace.limit) <= a.pace.limit and
              Enum.any?(Agent.work_outdates(w, a), &Agent.leads?(a, Agent.depth(a), fact, &1))))
    end)
  end

  # Whether the user has agreed to this act with their last words. A yes no longer counts once they say
  # something else.
  @spec agreed_to?(Agent.t(), String.t(), State.t()) :: boolean()
  defp agreed_to?(a, fact, s) do
    if f = Agent.find(a, fact) do
      Enum.any?(State.fact_gather(f, s.known), &Agent.confirm?(a, &1.fact))
    else
      false
    end
  end

  @doc """
  Whether this is in `always`, depends on a `Step.watch` fact and needs nothing from the user. It then doesn't
  have to wait until the rest of what the user said has been understood.
  """
  @spec urgent?(Agent.t(), String.t()) :: boolean()
  def urgent?(a, fact), do: fact in Agent.alerts(a) and Brief.agent_takes(a, fact) == []

  # Turns the next step into a move, if it can be done now. While the user's last words haven't been
  # understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
  # to and those that are `Step.urgent?`. Once the user has left, nothing is said to them, and no act with `away` is
  # started.
  @spec todo_move(Agent.t(), State.t(), Plan.todo()) :: move() | nil
  defp todo_move(a, s, {:start, fact}) do
    cond do
      Agent.away?(a, fact) and s.gone != nil ->
        nil

      not Agent.act?(a, fact) or urgent?(a, fact) or
          (free?(a, s) and (not s.unread or agreed_to?(a, fact, s))) ->
        {:start, fact}

      true ->
        nil
    end
  end

  defp todo_move(a, s, {:tell, fact}) do
    if is_nil(s.gone) and free?(a, s) and
         not (Agent.confirm?(a, fact) and (s.unread or untimely?(s) or unsettled?(a, fact, s))) do
      {:tell, fact}
    end
  end

  defp todo_move(_a, _s, {:skip, fact}), do: {:skip, fact}
  defp todo_move(_a, _s, _t), do: nil

  # Everything the engine should work on: first what's in `always`, then the request it's working on, then
  # whatever can already be done for the other requests.
  @spec agenda(Agent.t(), State.t()) :: [Plan.todo()]
  defp agenda(a, s) do
    plans = Enum.map(s.wants, &Plan.plan(a, s, &1))

    Enum.flat_map(a.always, &Plan.plan(a, s, &1)) ++
      (Enum.find(plans, fn way -> not Enum.any?(way, &Plan.todo_stuck?/1) end) || []) ++
      (plans |> Enum.flat_map(fn way -> way end) |> Enum.filter(&Plan.todo_ready?/1))
  end

  # The steps for everything in `always` that depends on a `Step.watch` fact. They come before everything else,
  # even before results that the user hasn't been told yet.
  @spec pressing(Agent.t(), State.t()) :: [Plan.todo()]
  defp pressing(a, s), do: Enum.flat_map(Agent.alerts(a), &Plan.plan(a, s, &1))

  @spec next_move(Agent.t(), State.t()) :: move() | nil
  defp next_move(a, s) do
    case Enum.find_value(pressing(a, s), &todo_move(a, s, &1)) do
      nil ->
        case Enum.find(s.wants, fn w ->
               if f = Agent.find(a, w), do: Plan.fact_holds?(f, s), else: true
             end) do
          nil ->
            case if free?(a, s) and is_nil(s.gone), do: List.first(s.receipts) do
              nil -> Enum.find_value(agenda(a, s), &todo_move(a, s, &1))
              news -> {:report, news}
            end

          w ->
            {:close, w}
        end

      move ->
        move
    end
  end

  # Says a line of the configuration.
  @spec tell(Agent.t(), Fact.t(), Agent.line(), State.t()) :: State.t()
  defp tell(a, f, line, s) do
    if State.fact_ready?(f, s.known) do
      inputs = State.fact_gather(f, s.known)
      tongue = State.agent_spoken(a, s.known)

      s =
        utter(
          %Turn{
            text: State.fill(tongue, line, inputs),
            line: f.name,
            inputs: inputs,
            roots: State.roots_of(a, s.known, Agent.depth(a), inputs),
            core: State.fill(tongue, State.gist(line), inputs)
          },
          s
        )

      if Agent.fact_confirms?(f), do: %{s | news: false, vain: false}, else: s
    else
      s
    end
  end

  @spec perform(Agent.t(), Agent.time(), move(), State.t()) :: State.t()
  defp perform(a, now, {:start, fact}, s) do
    if f = Agent.find(a, fact), do: start(a, now, f, s), else: s
  end

  defp perform(a, now, {:skip, fact}, s) do
    if f = Agent.find(a, fact), do: skip(a, now, f, s), else: s
  end

  defp perform(a, _now, {:tell, fact}, s) do
    case Agent.find(State.agent_speaking(a, s.known), fact) do
      nil ->
        s

      f ->
        case f.how do
          {:say, line} -> tell(a, f, line, s)
          {:confirm, %{line: line}} -> tell(a, f, line, s)
          _ -> s
        end
    end
  end

  defp perform(_a, _now, {:report, news}, s) do
    src =
      utter(
        %{
          news
          | id: 0,
            who: :agent,
            plain: "",
            hearing: :heard,
            own: false,
            line: nil,
            inputs: [],
            roots: [],
            receipt: true,
            seen: nil
        },
        s
      )

    %{src | receipts: Enum.drop(s.receipts, 1)}
  end

  defp perform(_a, _now, {:close, want}, s) do
    %{s | wants: Enum.filter(s.wants, &(&1 != want)), news: true, due: true}
  end

  # Does everything that can be done without a model.
  @spec drive(Agent.t(), Agent.time(), non_neg_integer(), State.t()) :: State.t()
  defp drive(_a, _now, 0, s), do: s

  defp drive(a, now, fuel, s) do
    case next_move(a, s) do
      nil -> s
      m -> drive(a, now, fuel - 1, perform(a, now, m, s))
    end
  end

  # The user asks again for something that is still in `wants`: they want it done first, tried again, or want
  # to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
  # it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
  @spec urge(Agent.t(), Fact.t(), State.t()) :: State.t()
  defp urge(a, f, s) do
    cond do
      not (Agent.fact_acts?(f) and Plan.running?(f, s)) ->
        left = Plan.refused(a, s, f.name)

        retry(a, f.name, %{
          s
          | wants: [f.name | Enum.filter(s.wants, &(&1 != f.name))],
            asked: Enum.reject(s.asked, &(&1.fact in left))
        })

      Enum.any?(Agent.fact_needed(f), &Agent.confirm?(a, &1)) ->
        %{
          s
          | runs:
              Enum.map(s.runs, fn r -> if r.fact == f.name, do: %{r | again: true}, else: r end)
        }

      true ->
        refuse("#{f.name} is being done already.", s)
    end
  end

  # Whether the last time this was done was with the values that are known now. Also true if it was never
  # done.
  @spec fact_repeats?(Fact.t(), State.t()) :: boolean()
  defp fact_repeats?(f, s) do
    case s.deeds |> Enum.reverse() |> Enum.find(&(&1.fact == f.name)) do
      nil -> true
      d -> State.undisturbed?(d.inputs, s.known)
    end
  end

  # Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
  # isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
  # after the act. If the user has named another choice, that is a change, even if it's too early to note it.
  @spec done_as?(String.t(), State.t()) :: boolean()
  defp done_as?(w, s) do
    case State.look(s.known, w) do
      nil ->
        false

      k ->
        State.undisturbed?(k.inputs, s.known) and
          not Enum.any?(s.hints, fn h ->
            Enum.any?(k.inputs, fn i ->
              i.fact == h.fact and not Agent.value_reads?(i.value, h.value.text)
            end)
          end)
    end
  end

  # The user may want it once more, or may only have asked about the one that has just been done. The next model call
  # sees that it's done, so it can tell.
  @spec doubt(String.t(), State.t()) :: State.t()
  defp doubt(w, s) do
    refuse(
      "#{w}" <>
        " has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it.",
      %{
        s
        | repeats: [%Repeat{fact: w, since: s.next_id} | Enum.filter(s.repeats, &(&1.fact != w))]
      }
    )
  end

  # The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
  # want it done once more. If the user has said nothing `new`, there is only the model's word for it, and a
  # request that the model was already told about (`shown`) is ignored. If it was done while the model was writing,
  # the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
  # I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
  # more after that, it is `sure`.
  @spec want(Agent.t(), [String.t()], boolean(), boolean(), String.t(), State.t()) :: State.t()
  defp want(a, shown, new, sure, w, s) do
    case if w in a.can, do: Agent.find(a, w) do
      nil ->
        refuse("They cannot ask for #{w}.", s)

      f ->
        cond do
          not new and (w in shown or (s.leaving and done_as?(w, s))) ->
            s

          w in shown and w in s.wants ->
            urge(a, f, s)

          Plan.fact_holds?(f, s) and not Agent.fact_acts?(f) ->
            s

          not new and Plan.refused(a, s, w) != [] ->
            s

          done_as?(w, s) and
              (w in shown or
                 (new and not sure and Enum.any?(Agent.fact_needed(f), &Agent.confirm?(a, &1)))) ->
            doubt(w, s)

          not new and done_as?(w, s) ->
            refuse(
              "#{w}" <>
                " is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote.",
              s
            )

          Plan.fact_holds?(f, s) and not Enum.any?(Agent.fact_needed(f), &Agent.confirm?(a, &1)) and
              fact_repeats?(f, s) ->
            refuse("#{w} is done already, with the same values.", s)

          true ->
            s = %{
              s
              | known: State.forget(s.known, [w]),
                wants: [w | Enum.filter(s.wants, &(&1 != w))]
            }

            left = Plan.refused(a, s, w) ++ Agent.fact_needed(f)

            retry(a, w, %{
              s
              | asked: Enum.reject(s.asked, &(&1.fact in left)),
                declined: Enum.reject(s.declined, &(&1.fact in left))
            })
        end
    end
  end

  # Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
  # said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
  # have to ask for it themselves first.
  @spec idea?(Agent.t(), [String.t()], String.t(), State.t()) :: boolean()
  defp idea?(a, shown, w, s) do
    s.settled and w not in shown and w not in s.wants and not done_as?(w, s) and
      ((f = Agent.find(a, w)) != nil and
         (w in a.can and Agent.fact_acts?(f) and
            not Enum.any?(Agent.fact_needed(f), &Agent.confirm?(a, &1))))
  end

  # Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
  # user hears what the model says with it.
  @spec wish(Agent.t(), Thought.t(), boolean(), String.t(), State.t()) :: State.t()
  defp wish(a, t, new, w, s) do
    cond do
      not idea?(a, t.wants, w, s) ->
        sure = Enum.any?(s.repeats, fn r -> r.fact == w and r.since <= t.id end)
        want(a, t.wants, new or sure, sure, w, s)

      t.muted ->
        s

      Enum.any?(s.talk, &(&1.id == t.id)) ->
        %{s | offered: [w | Enum.filter(s.offered, &(&1 != w))]}

      true ->
        refuse(
          "They have not asked for #{w}" <>
            ", so it is not done. Offer it to them, and note want when they accept.",
          s
        )
    end
  end

  # Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
  # is taken, because the note can change values or hand the conversation over to a person.
  @spec honour(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp honour(a, now, s) do
    Enum.find_value(agenda(a, s), fn
      {:start, fact} -> if agreed_to?(a, fact, s), do: perform(a, now, {:start, fact}, s)
      _t -> nil
    end) || s
  end

  # The values that the model asks back about, as they were before its note. This only counts if the model has
  # said something to the user. Facts that the application supplies are left out, because the user can't confirm
  # them with a yes or no.
  @spec asked_back(Agent.t(), [Known.t()], [String.t()], State.t()) :: [Input.t()]
  defp asked_back(a, before, asked, s) do
    if Brief.spoke?(s) do
      asked
      |> Enum.map(fn fact ->
        if (f = Agent.find(a, fact)) == nil or Agent.fact_supplied?(f) do
          nil
        else
          if k = State.look(before, fact), do: %Input{fact: fact, value: k.value, trust: k.trust}
        end
      end)
      |> Enum.reject(&is_nil/1)
    else
      []
    end
  end

  # Remembers what the model asks back about, which delays the engine's own question. This works three times
  # in a row. As long as the user says nothing `new`, it counts as the same time.
  @spec hold(boolean(), [Input.t()], State.t()) :: State.t()
  defp hold(new, back, s) do
    cond do
      back == [] -> %{s | rechecks: if(new, do: 0, else: s.rechecks)}
      not new and s.recheck != [] -> %{s | recheck: back}
      s.rechecks < 3 -> %{s | recheck: back, rechecks: s.rechecks + 1}
      true -> s
    end
  end

  # Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
  # engine can't continue without it anyway.
  @spec seek(Agent.t(), [String.t()], State.t()) :: State.t()
  defp seek(a, asked, s) do
    if Brief.spoke?(s) do
      %{s | sought: Enum.filter(Plan.missing(a, s), fn x -> x in asked or x in s.sought end)}
    else
      s
    end
  end

  # Whether this is picked from a list that isn't there yet.
  @spec early?(Agent.t(), State.t(), String.t()) :: boolean()
  defp early?(a, s, fact) do
    case Agent.find(a, fact) do
      nil ->
        false

      f ->
        case f.how do
          {:pick, list} -> is_nil(State.look(s.known, list)) and not f.secret
          _ -> false
        end
    end
  end

  # Whether the text that was noted for a choice names this item, in full or in part.
  @spec item_named?(Item.t(), String.t()) :: boolean()
  defp item_named?(i, text) do
    Enum.any?([i.text | Enum.map(i.also, & &1.text)], fn name ->
      Prelude.has?(name, text) or Prelude.has?(text, name)
    end)
  end

  # Whether this note is about the second of two things that the user asked for at once, when only the first
  # is done. Older words can count for the second one, but it has to be on the list that they chose from.
  # Otherwise the model might repeat something that was about the first one, like "as soon as possible".
  @spec another?(Agent.t(), Note.t(), State.t()) :: boolean()
  defp another?(a, n, s) do
    used = for(d <- s.deeds, i <- d.inputs, i.fact == n.fact, do: i)

    list =
      if k =
           if(l = Prelude.map_some(Agent.find(a, n.fact), &Agent.fact_list/1),
             do: Enum.find(s.known, &(&1.fact == l))
           ) do
        k.value.items
      end

    named = Enum.filter(list || [], &item_named?(&1, n.value.text))

    used != [] and named != [] and
      not Enum.any?(named, fn i -> Enum.any?(used, &(&1.value.data == i.data)) end) and
      State.quoted?(s.talk, 0, n.quote)
  end

  # The hints after this note. A hint is dropped once the choice is known.
  @spec hinted(Agent.t(), [Note.t()], State.t()) :: [Note.t()]
  defp hinted(a, notes, s) do
    new =
      Enum.filter(notes, fn n ->
        early?(a, s, n.fact) and (State.quoted?(s.talk, s.latest, n.quote) or another?(a, n, s))
      end)

    Enum.filter(s.hints, fn h ->
      is_nil(State.look(s.known, h.fact)) and not Enum.any?(new, &(&1.fact == h.fact))
    end) ++ new
  end

  # Whether the user has just said yes to a question about this request, and the model already knew about the
  # request. If something about it didn't work out, noting it again means more than that yes.
  @spec consented?(Agent.t(), [String.t()], State.t(), String.t()) :: boolean()
  defp consented?(a, shown, s, w) do
    w in shown and (s.agreed != nil and Agent.leads?(a, Agent.depth(a), w, s.agreed)) and
      not Enum.any?(Plan.plan(a, s, w), &Plan.todo_fix?(&1))
  end

  # The user asks for something else while application code is running. New values are then taken to be for
  # the new request.
  @spec pass_on([String.t()], State.t()) :: State.t()
  defp pass_on(wants, s) do
    if wants == [] do
      s
    else
      %{
        s
        | runs: Enum.map(s.runs, fn r -> if r.fact in wants, do: r, else: %{r | past: true} end)
      }
    end
  end

  # The facts in a note that show which way the user wants to go, clearest first. If the model asks for
  # something that it wasn't told is missing, that must be because of what the user has just said, so it comes
  # first. What it was told is missing comes last, because the model asks for that in any case.
  @spec notes_named(Notes.t(), Thought.t()) :: [String.t()]
  defp notes_named(notes, t) do
    Enum.reject(notes.asked, &(&1 in t.shown)) ++
      Enum.map(notes.facts, & &1.fact) ++ Enum.filter(notes.asked, &(&1 in t.shown))
  end

  # Whether the user has been asked this question with the values that are known now, even if they interrupted
  # it.
  @spec was_put?(Agent.t(), State.t(), String.t()) :: boolean()
  defp was_put?(a, s, fact) do
    Enum.any?(s.asked, fn q ->
      q.fact == fact and State.current?(Plan.lasting(a, q.roots), s.known)
    end) or
      Enum.any?(s.talk, fn t ->
        t.line == fact and t.hearing == :cut and State.current?(Plan.lasting(a, t.roots), s.known)
      end)
  end

  # Whether the current request only needs a yes that the user hasn't been asked for yet.
  @spec ahead?(Agent.t(), State.t()) :: boolean()
  defp ahead?(a, s) do
    way = Plan.focus(a, s)

    next =
      if w =
           Enum.find(s.wants, fn w -> not Enum.any?(Plan.plan(a, s, w), &Plan.todo_stuck?/1) end) do
        Agent.find(a, w)
      end

    next != nil and Enum.any?(Agent.fact_needed(next), &Agent.confirm?(a, &1)) and
      not Enum.any?(way, fn t ->
        match?({:ask, _}, t) or match?({:outside, _}, t) or match?({:fix, _}, t)
      end) and
      Enum.any?(way, fn
        {:tell, fact} -> not was_put?(a, s, fact)
        {:skip, _} -> true
        {:start, fact} -> not Agent.act?(a, fact)
        {:busy, fact} -> not Agent.act?(a, fact) and not Agent.confirm?(a, fact)
        _t -> false
      end)
  end

  # Whether this request is waiting for the user, or for something that they may have to do.
  @spec waits?(Agent.t(), State.t(), String.t()) :: boolean()
  defp waits?(a, s, w) do
    Enum.any?(Plan.plan(a, s, w), fn
      {:ask, _} -> true
      {:outside, _} -> true
      {:fix, %{fact: fact3, reason: reason}} -> not State.knows?(s, fact3, reason, false)
      {:tell, fact4} -> Agent.confirm?(a, fact4)
      {:busy, fact5} -> Agent.confirm?(a, fact5)
      _t -> false
    end)
  end

  # The model says that the user is leaving. This only counts if the user has said something `new`, or if the
  # model was `asked` about it. The quote has to be in what they said last, because models like to say goodbye first
  # and then take their own words for the user's. The model may also think that something is done when it isn't. So the
  # engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
  # it, or if anything else is missing, the model is asked once whether the user really wants to go.
  @spec part(Agent.t(), Notes.t(), boolean(), boolean(), State.t()) :: State.t()
  defp part(a, notes, new, asked, s) do
    case notes.bye do
      nil ->
        s

      words ->
        cond do
          not (new or asked) or ahead?(a, s) ->
            s

          not asked and not State.quoted?(s.talk, s.latest, words) ->
            refuse(Brief.not_theirs(words), s)

          new and Enum.any?(s.wants, &waits?(a, s, &1)) ->
            refuse(Brief.too_early(), s)

          true ->
            %{s | leaving: true}
        end
    end
  end

  # What the model is told when it leaves something out and the user hasn't said so.
  @spec not_left_out(String.t()) :: String.t()
  defp not_left_out(fact) do
    "They have not said that they leave out #{fact}" <>
      ". Ask them for it, or quote the words in which they said so."
  end

  # What the model is told when it leaves out something that can't be left out.
  @spec not_without(String.t()) :: String.t()
  defp not_without(fact) do
    "It does not go without #{fact}. If they do not want to give it, tell them so."
  end

  # Whether the user can leave this out.
  @spec agent_spares?(Agent.t(), String.t()) :: boolean()
  defp agent_spares?(a, fact) do
    Prelude.map_some(Agent.find(a, fact), &Agent.fact_blank/1) != nil
  end

  @spec waive_one(State.t(), Omission.t()) :: State.t()
  defp waive_one(s, x) do
    %{
      s
      | known:
          if(State.stated(s.known, x.fact), do: State.retire(s.known, [x.fact]), else: s.known),
        waived: if(x.fact in s.waived, do: s.waived, else: s.waived ++ [x.fact])
    }
  end

  # Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
  # The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
  # the user for.
  @spec waive(Agent.t(), [Omission.t()], State.t()) :: State.t()
  defp waive(a, without, s) do
    without
    |> Enum.filter(fn x ->
      agent_spares?(a, x.fact) and State.quoted?(s.talk, s.latest, x.quote)
    end)
    |> Enum.reduce(s, fn x, s -> waive_one(s, x) end)
  end

  # Tells the model that something doesn't count as left out, but only while it's missing. Models note the
  # same omission again and again with the old quote. If they were called again for that, they would ask for
  # something that is already settled. There's also nothing to correct if the model has `asked` the user for it in
  # the same answer. Once the user has left, they can't be asked or told anything.
  @spec dispute(Agent.t(), [Omission.t()], [String.t()], State.t()) :: State.t()
  defp dispute(a, without, asked, s) do
    gaps = if s.gone, do: [], else: Plan.missing(a, s)

    %{
      s
      | refused:
          s.refused ++
            for x <- without, x.fact in gaps and x.fact not in asked do
              if agent_spares?(a, x.fact), do: not_left_out(x.fact), else: not_without(x.fact)
            end
    }
  end

  # The part of a note that still counts once the user has left. They can't be asked, waited for or handed
  # over to a person any more, and nobody needs the answer to a what-if.
  @spec notes_last(Notes.t()) :: Notes.t()
  defp notes_last(notes) do
    %{notes | asked: [], suppose: [], wait: false, human: false, bye: nil}
  end

  # Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
  # engine continues with what it has.
  @spec contented(Agent.t(), State.t()) :: State.t()
  defp contented(a, s) do
    %{s | refused: [], hints: Enum.filter(s.hints, &early?(a, s, &1.fact))}
  end

  # If the model has said anything, the user counts as told about the failures that the model was shown.
  @spec admit(Thought.t(), State.t()) :: State.t()
  defp admit(t, s) do
    %{
      s
      | admitted:
          s.admitted ++
            if(t.muted or not Enum.any?(s.talk, &(&1.id == t.id)),
              do: [],
              else: Enum.map(t.failed, &%Admission{run: &1, turn: t.id})
            )
    }
  end

  @spec take_notes(Agent.t(), Agent.time(), Thought.t(), Notes.t(), State.t()) :: State.t()
  defp take_notes(a, now, t, notes, s) do
    notes = if s.gone, do: notes_last(notes), else: notes
    new = s.unread
    before = s.known
    asked = if t.muted, do: [], else: notes.asked
    named = notes_named(notes, t)

    s = %{
      s
      | leaning: named ++ Enum.reject(s.leaning, &(&1 in named)),
        unread: false,
        offered: if(s.settled, do: s.offered, else: []),
        refused: s.refused ++ notes.faults,
        hints: hinted(a, notes.facts, s),
        lacked: Plan.arrived(a, s)
    }

    agreed = Enum.filter(notes.want, &consented?(a, t.wants, s, &1))
    s = if s.agreed, do: honour(a, now, s), else: s
    s = take_all(a, now, notes.facts, asked, waive(a, notes.without, s))
    more = Enum.any?(notes.want, &(&1 not in t.wants))

    s =
      notes.want
      |> Enum.reject(fn w -> w in agreed or (more and w in t.wants) end)
      |> Enum.reverse()
      |> Enum.reduce(s, fn w, s2 -> wish(a, t, new, w, s2) end)

    s = pass_on(notes.want, s)
    s = Enum.reduce(notes.suppose, s, fn x, s2 -> suppose(a, now, s2, x) end)
    s = hold(new, asked_back(a, before, asked, s), s)
    s = dispute(a, notes.without, asked, seek(a, asked, s))

    s = %{
      s
      | wants: Enum.reject(s.wants, fn w -> w in notes.drop and w not in notes.want end),
        settled: s.settled or s.refused == [],
        patient: s.patient or notes.wait,
        hints: hinted(a, notes.facts, s)
    }

    s = part(a, notes, new, t.parting, s)

    cond do
      notes.human and a.human ->
        hand_off("they need a person", s)

      s.refused != [] and s.extra < 2 ->
        %{s | news: true, due: s.due or not Brief.their_turn?(a, admit(t, s)), extra: s.extra + 1}

      s.gone != nil ->
        contented(a, s)

      true ->
        s
    end
  end

  # The words of the model are complete, and what the user said has been dealt with. The user now counts as
  # told about the what-ifs that the model was shown, except for those that another turn is telling them right
  # now. If the model's words were cut off or dropped, nothing counts as told.
  @spec end_thought(Thought.t(), State.t()) :: State.t()
  defp end_thought(t, s) do
    spoke = Enum.any?(s.talk, &(&1.id == t.id))
    src = admit(t, s)

    %{
      src
      | asides:
          Enum.map(s.asides, fn x ->
            if not t.muted and x.text in t.asides and not State.aside_telling?(x, s) do
              %{x | turn: t.id}
            else
              x
            end
          end),
        thought: nil,
        news: s.news or (t.muted and t.due),
        unread: false,
        due: s.due or (t.muted and t.due),
        lost: 0,
        repeats: Enum.filter(s.repeats, &(t.id < &1.since)),
        out: if(spoke, do: s.out ++ [{:close, t.id}], else: s.out)
    }
  end

  # The model call is over. The model gets another turn if something is missing that it didn't ask for, either
  # because it couldn't know about it or because it answered without a note. It also gets one if the user has a
  # new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
  # note counts.
  @spec wrap_up(Agent.t(), Thought.t(), State.t()) :: State.t()
  defp wrap_up(a, t, s) do
    forgetful = s.unread and not t.noted
    s = end_thought(t, s)
    gaps = Plan.missing(a, s)

    hanging =
      gaps != [] and not s.patient and not s.leaving and not t.muted and
        not Enum.any?(gaps, &(&1 in t.asked)) and
        (forgetful or not Enum.any?(gaps, &(&1 in t.shown)))

    vain =
      Enum.any?(s.wants, fn w ->
        w not in t.wants and Enum.any?(Plan.plan(a, s, w), &Plan.todo_stuck?/1)
      end)

    s =
      cond do
        s.gone != nil ->
          cond do
            t.noted ->
              s

            hanging and forgetful and s.extra < 2 ->
              %{s | news: true, unread: true, extra: s.extra + 1}

            true ->
              contented(a, s)
          end

        (hanging or vain) and not s.news and s.extra < 2 ->
          %{s | news: true, extra: s.extra + 1}

        true ->
          s
      end

    %{s | urged: s.urged or (s.news and s.unanswered and not t.muted)}
  end

  # These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
  # was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
  # the user knows.
  @spec untold([non_neg_integer()], State.t()) :: State.t()
  defp untold(turns, s) do
    lost = Enum.filter(s.asides, fn x -> Enum.any?(turns, &(x.turn == &1)) end)

    %{
      s
      | admitted: Enum.reject(s.admitted, &(&1.turn in turns)),
        asides:
          Enum.map(s.asides, fn x ->
            if Enum.any?(turns, &(x.turn == &1)), do: %{x | turn: nil}, else: x
          end),
        thought:
          if(s.thought,
            do: %{
              s.thought
              | asides:
                  Enum.reject(s.thought.asides, fn text -> Enum.any?(lost, &(&1.text == text)) end)
            }
          )
    }
  end

  # Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
  # The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
  # for the output to report it, because the model would otherwise think that the user has heard it.
  @spec withdraw(State.t()) :: State.t()
  defp withdraw(s) do
    left = Enum.filter(s.talk, &(&1.hearing == :saying))

    untold(Enum.map(left, & &1.id), %{
      s
      | talk: Enum.filter(s.talk, &(&1.hearing != :saying)),
        receipts: s.receipts ++ Enum.filter(left, & &1.receipt),
        thought:
          if(s.thought,
            do: %{
              s.thought
              | muted: s.thought.muted or Enum.any?(left, &State.turn_of?(&1, s.thought.id))
            }
          ),
        out: s.out ++ [:hush]
    })
  end

  # Whether something in `always` that depends on this fact can start or be said now.
  @spec calls?(Agent.t(), State.t(), String.t()) :: boolean()
  defp calls?(a, s, fact) do
    Enum.any?(a.always, fn w ->
      Agent.leads?(a, Agent.depth(a), w, fact) and
        Enum.any?(Plan.plan(a, s, w), fn t -> match?({:start, _}, t) or match?({:tell, _}, t) end)
    end)
  end

  # Takes back the answer and everything that is still waiting to be said, because it was made without knowing
  # what the check has found. An open question would be in the way, so it's closed and asked again later.
  @spec alert(State.t()) :: State.t()
  defp alert(s) do
    s = drop_thought(s)
    s = if audible?(s) and not s.person, do: withdraw(s), else: s
    %{s | question: nil, news: true, due: true}
  end

  # Whether something in `always` that a `Step.watch` fact calls for could happen now if there were no answer on its
  # way. That's the case if the check found it while the user was still talking.
  @spec summoned?(Agent.t(), State.t()) :: boolean()
  defp summoned?(a, s) do
    after_ = alert(s)

    not s.person and is_nil(s.gone) and
      Enum.any?(a.facts, fn f ->
        Agent.fact_watched?(f) and
          ((k = State.look(s.known, f.name)) != nil and k.value.data != "false") and
          Enum.any?(a.always, fn w ->
            Agent.leads?(a, Agent.depth(a), w, f.name) and
              Enum.any?(Plan.plan(a, after_, w), fn
                {:start, _} = t -> todo_move(a, after_, t) != nil
                {:tell, _} = t -> todo_move(a, after_, t) != nil
                _t -> false
              end)
          end)
      end)
  end

  # Continues with a model call once nothing holds it back any more: first with how the reply was read, then
  # with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
  # done!" would come too early. If a `Step.watch` fact calls for something else first, and nothing of the answer has been said
  # yet, the answer is dropped.
  @spec proceed(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp proceed(a, now, s) do
    case s.thought do
      nil ->
        s

      t ->
        cond do
          not watching?(s) and not Enum.any?(s.talk, &State.turn_of?(&1, t.id)) and
              summoned?(a, s) ->
            alert(s)

          State.thought_held?(t) or watching?(s) ->
            s

          true ->
            s = if t.question, do: judge(a, now, t.question, t.reading || :other, s), else: s
            next = %{t | question: nil, words: "", muted: t.muted or t.reading == :yes}
            s = %{s | thought: next}
            s = if next.muted, do: s, else: voice(next.id, t.words, s)
            s = if t.notes, do: take_notes(a, now, next, t.notes, s), else: s
            s = %{s | thought: if(s.thought, do: %{s.thought | notes: nil})}
            if next.finished and s.thought != nil, do: wrap_up(a, next, s), else: s
        end
    end
  end

  @spec on_spoke(non_neg_integer(), String.t(), State.t()) :: State.t()
  defp on_spoke(call, text, s) do
    case s.thought do
      nil ->
        s

      t ->
        cond do
          t.id != call or t.noted or t.muted ->
            s

          State.thought_held?(t) or watching?(s) ->
            %{s | thought: %{t | words: "#{t.words}#{text}"}}

          true ->
            voice(t.id, text, s)
        end
    end
  end

  @spec on_read(Agent.t(), Agent.time(), non_neg_integer(), State.reading(), State.t()) ::
          State.t()
  defp on_read(a, now, call, reading, s) do
    case s.thought do
      nil ->
        s

      t ->
        if t.id != call or is_nil(t.question) or t.reading != nil do
          s
        else
          proceed(a, now, %{s | thought: %{t | reading: reading}})
        end
    end
  end

  @spec on_noted(Agent.t(), Agent.time(), non_neg_integer(), Notes.t(), State.t()) :: State.t()
  defp on_noted(a, now, call, notes, s) do
    case s.thought do
      nil ->
        s

      t ->
        if t.id != call or t.noted do
          s
        else
          proceed(a, now, %{s | thought: %{t | asked: notes.asked, noted: true, notes: notes}})
        end
    end
  end

  @spec on_thought(Agent.t(), Agent.time(), non_neg_integer(), State.t()) :: State.t()
  defp on_thought(a, now, call, s) do
    case s.thought do
      nil -> s
      t -> if t.id != call, do: s, else: proceed(a, now, %{s | thought: %{t | finished: true}})
    end
  end

  # Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
  # that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
  # help to show them again.
  @spec untaken?(Agent.t(), State.t()) :: boolean()
  defp untaken?(a, s) do
    (s.unread and
       Enum.any?(s.talk, fn t ->
         t.who == :person and s.latest <= t.id and t.plain != "" and t.id not in s.hidden
       end)) or Enum.any?(s.refused, &(&1 != Brief.too_early())) or
      Enum.any?(s.hints, fn h ->
        is_nil(State.look(s.known, h.fact)) and not early?(a, s, h.fact)
      end)
  end

  # The failed runs that the model is told about now and that the user doesn't know about yet.
  @spec untold_failures(Agent.t(), State.t()) :: [non_neg_integer()]
  defp untold_failures(a, s) do
    for x <- s.failures,
        not State.knows?(s, x.fact, x.reason, false) and
          Enum.any?(s.wants, fn w ->
            Enum.any?(Plan.plan(a, s, w), &(&1 == {:fix, %{fact: x.fact, reason: x.reason}}))
          end) do
      x.id
    end
  end

  # Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
  # that the user has said no to aren't shown as something they want, so that the model can note them if the user
  # wants them after all. If the application has supplied something that was missing, that may be what the user
  # asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
  @spec think(Agent.t(), Agent.time(), String.t() | nil, String.t(), State.t()) :: State.t()
  defp think(a, now, guess, draft, s) do
    question = Brief.answered(a, s)
    shown = shelve(a, s)
    mending = Brief.mends?(a, shown)
    come = Plan.arrived(a, s)

    %{
      s
      | thought: %Thought{
          id: s.next_id,
          since: now,
          guess: guess,
          draft: draft,
          question: question,
          muted: mending,
          mending: mending,
          shown: Plan.missing(a, shown),
          wants: shown.wants,
          asides: for(x <- s.asides, not State.aside_told?(x, s), do: x.text),
          failed: untold_failures(a, shown),
          due: s.due,
          parting: Brief.too_early() in s.refused,
          vital: untaken?(a, s)
        },
        news: false,
        due: false,
        refused: [],
        extra: if(come == [], do: s.extra, else: 0),
        calls: if(come == [], do: s.calls + 1, else: 1),
        patient: s.patient and come == [],
        recheck:
          Enum.reject(s.recheck, fn i ->
            Enum.any?(s.wants, fn w ->
              Agent.leads?(a, Agent.depth(a), w, i.fact) and
                Enum.any?(come, &Agent.leads?(a, Agent.depth(a), w, &1))
            end)
          end),
        lacked: [],
        lull: false,
        next_id: s.next_id + 1,
        out:
          s.out ++
            [
              {:think,
               %{
                 id: s.next_id,
                 prompt: Brief.brief(a, shown),
                 exchange: if(question, do: Brief.question_exchange(question, a, s))
               }}
            ]
    }
  end

  # Whether the agent has said nothing after this turn.
  @spec last?(non_neg_integer(), State.t()) :: boolean()
  defp last?(turn, s) do
    if x = s.talk |> Enum.filter(&(&1.who == :agent)) |> List.last() do
      x.id == turn
    else
      false
    end
  end

  # Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
  # heard something else since, their words aren't an answer to it.
  @spec hear(String.t(), String.t(), non_neg_integer() | nil, State.t()) :: State.t()
  defp hear(text, plain, seen, s) do
    %{
      s
      | talk:
          s.talk ++ [%Turn{id: s.next_id, who: :person, text: text, plain: plain, seen: seen}],
        question:
          if(s.question,
            do:
              if(s.question.turn <= (seen || s.question.turn) and last?(s.question.turn, s),
                do: s.question
              )
          ),
        unread: true,
        settled: false,
        latest: if(s.unread, do: s.latest, else: s.next_id),
        hints: [],
        next_id: s.next_id + 1
    }
  end

  # Resets the counts when the user says something. A yes that hasn't been used by then no longer counts.
  @spec fresh(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp fresh(a, now, s) do
    %{
      s
      | known: Enum.reject(s.known, &Agent.confirm?(a, &1.fact)),
        asides: Enum.reject(s.asides, &State.aside_told?(&1, s)),
        refused: [],
        extra: 0,
        calls: 0,
        person: false,
        owed: now + a.pace.first,
        unanswered: true,
        urged: false,
        agreed: nil,
        vain: false,
        fillers: 0,
        missed: 0,
        quiet: nil,
        patient: false,
        recheck: [],
        sought: [],
        begged: s.begged ++ s.sought,
        repeats: [],
        lacked: [],
        nudged: 0,
        lull: false,
        leaving: false
    }
  end

  # What the agent said last, as context for the check for `Step.watch` facts. The words of a `confirm` question
  # are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
  # week. Shall I book it?" must not be taken for an alarm.
  @spec backdrop(Agent.t(), State.t()) :: String.t()
  defp backdrop(a, s) do
    case s.talk |> Enum.filter(&(&1.who == :agent)) |> List.last() do
      nil ->
        ""

      t ->
        if t.line != nil and Agent.confirm?(a, t.line) do
          "(reads back what it is about to do, and asks whether that is right)"
        else
          t.text
        end
    end
  end

  # Starts a check for `Step.watch` facts, on everything in `heard` that the user has said and that hasn't been
  # understood yet.
  @spec look_out(Agent.t(), Agent.time(), String.t() | nil, State.t(), State.t()) :: State.t()
  defp look_out(a, now, guess, heard, s) do
    if Enum.any?(a.facts, &Agent.fact_watched?/1) do
      %{
        s
        | lookouts: s.lookouts ++ [%Lookout{id: s.next_id, since: now, guess: guess}],
          next_id: s.next_id + 1,
          out:
            s.out ++
              [
                {:watch,
                 %{
                   id: s.next_id,
                   exchange: %Exchange{
                     question: backdrop(a, heard),
                     reply:
                       Enum.join(
                         for(
                           t <- heard.talk,
                           t.who == :person and heard.latest <= t.id and t.plain != "",
                           do: t.text
                         ),
                         " "
                       )
                   }
                 }}
              ]
      }
    else
      s
    end
  end

  # Sets every `Step.watch` fact that isn't known yet to `false`.
  @spec calm(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp calm(a, now, s) do
    Enum.reduce(a.facts, s, fn f, s2 ->
      if not Agent.fact_watched?(f) or State.look(s2.known, f.name) != nil do
        s2
      else
        %{
          s2
          | known:
              State.learn(s2.known, %Known{
                fact: f.name,
                value: Agent.value_unseen(),
                trust: :assumed,
                since: now
              })
        }
      end
    end)
  end

  # Cancels the checks that were started on a guess, because the user didn't say that after all.
  @spec drop_guesses(State.t()) :: State.t()
  defp drop_guesses(s) do
    %{
      s
      | lookouts: Enum.filter(s.lookouts, &is_nil(&1.guess)),
        out: s.out ++ for(w <- s.lookouts, w.guess, do: {:forget, w.id})
    }
  end

  # Stores one of the `Step.watch` facts that a check has found.
  @spec sign(Agent.t(), Agent.time(), State.t(), Note.t()) :: State.t()
  defp sign(a, now, s, n) do
    case Agent.find(a, n.fact) do
      nil ->
        s

      f ->
        if not Agent.fact_watched?(f) or
             ((k = State.look(s.known, f.name)) != nil and k.value.data == n.value.data) do
          s
        else
          src = n.value
          value = %{src | items: []}

          %{
            s
            | known:
                State.learn(s.known, %Known{
                  fact: f.name,
                  value: value,
                  trust: :assumed,
                  since: now
                })
          }
        end
    end
  end

  # A `Step.watch` fact no longer applies. An answer that was made before this was known would only confuse the
  # user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
  @spec all_clear(State.t()) :: State.t()
  defp all_clear(s) do
    heard = if s.thought, do: Enum.any?(s.talk, &State.turn_of?(&1, s.thought.id)), else: false
    src = if heard, do: s, else: drop_thought(s)
    %{src | news: true, due: true}
  end

  # Stores the result of a check as soon as it's certain that the user has said those words. If something in
  # `always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
  # in its way.
  @spec heed(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp heed(a, now, s) do
    case Enum.find(s.lookouts, fn w -> is_nil(w.guess) and w.found != nil end) do
      nil ->
        s

      w ->
        notes = w.found || []
        before = s.known
        s = Enum.reduce(notes, s, fn n, s2 -> sign(a, now, s2, n) end)
        s = %{s | lookouts: Enum.filter(s.lookouts, &(&1.id != w.id))}

        new =
          Enum.filter(notes, fn n ->
            if(k = State.look(before, n.fact), do: k.value.data) !=
              if k = State.look(s.known, n.fact), do: k.value.data
          end)

        cond do
          s.gone != nil -> s
          Enum.any?(new, fn n -> n.value.data != "false" and calls?(a, s, n.fact) end) -> alert(s)
          Enum.any?(new, &(&1.value.data == "false")) -> all_clear(s)
          true -> s
        end
    end
  end

  @spec on_sensed(Agent.t(), Agent.time(), non_neg_integer(), [Note.t()], State.t()) :: State.t()
  defp on_sensed(a, now, id, found, s) do
    proceed(
      a,
      now,
      heed(a, now, %{
        s
        | lookouts:
            Enum.map(s.lookouts, fn w ->
              if w.id == id and is_nil(w.found), do: %{w | found: found}, else: w
            end)
      })
    )
  end

  # The agent was cut off in turn `t`, but the user didn't want to say anything, so the model continues from
  # there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
  # is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
  # again.
  @spec resume(Agent.t(), Agent.time(), Turn.t() | nil, State.t()) :: State.t()
  defp resume(a, now, t, s) do
    own = if t, do: t.own, else: false
    s = if own, do: %{s | sought: []}, else: s

    cond do
      t != nil and (s.news or s.extra < 2) ->
        s = if own and audible?(s), do: withdraw(s), else: s

        %{
          s
          | news: true,
            due: s.due or own,
            extra: if(s.news, do: s.extra, else: s.extra + 1),
            owed: now + a.pace.first
        }

      s.news ->
        %{s | owed: now + a.pace.first}

      true ->
        s
    end
  end

  # What sounded like the user was only noise.
  @spec on_noise(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp on_noise(a, now, s) do
    guessed = if s.thought, do: s.thought.guess != nil, else: false
    s = drop_guesses(if guessed, do: drop_thought(s), else: s)
    last = if t = List.last(s.talk), do: if(t.who == :agent and t.hearing == :cut, do: t)
    resume(a, now, last, %{s | person: false})
  end

  # Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
  # words may be the reply to a question, they have to be exactly the same, including the punctuation.
  @spec thought_fits?(Thought.t(), String.t(), String.t(), Question.t() | nil) :: boolean()
  defp thought_fits?(t, text, plain, question) do
    t.guess == plain and if(t.question, do: t.question.turn) == if(question, do: question.turn) and
      (is_nil(t.question) or t.draft == text)
  end

  # The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
  # away.
  @spec on_said(
          Agent.t(),
          Agent.time(),
          String.t(),
          String.t(),
          non_neg_integer() | nil,
          State.t()
        ) :: State.t()
  defp on_said(a, now, text, plain, seen, s) do
    if plain == "" do
      on_noise(a, now, s)
    else
      next = hear(text, plain, seen, fresh(a, now, s))

      next =
        if Enum.any?(next.lookouts, &(&1.guess == plain)) do
          %{
            next
            | lookouts:
                Enum.map(next.lookouts, fn w ->
                  if w.guess == plain, do: %{w | guess: nil}, else: w
                end)
          }
        else
          look_out(a, now, nil, next, drop_guesses(next))
        end

      next =
        case s.thought do
          nil ->
            %{next | news: true}

          t ->
            if thought_fits?(t, text, plain, Brief.answered(a, next)) and not s.news do
              %{next | thought: %{t | guess: nil}}
            else
              src = abandon(next)
              %{src | news: true}
            end
        end

      proceed(a, now, heed(a, now, next))
    end
  end

  # Prepares an answer before it's certain that the user has finished. Its words and its note are held back
  # until then.
  @spec on_maybe(Agent.t(), Agent.time(), String.t(), String.t(), State.t()) :: State.t()
  defp on_maybe(a, now, text, plain, s) do
    s = %{s | person: true}
    heard = hear(text, plain, nil, s)

    if plain == "" or
         (s.thought != nil and thought_fits?(s.thought, text, plain, Brief.answered(a, heard))) do
      s
    else
      s = drop_guesses(drop_thought(s))
      s = look_out(a, now, plain, hear(text, plain, nil, s), s)
      next = think(a, now, plain, text, hear(text, plain, nil, s))

      %{
        next
        | talk: s.talk,
          question: s.question,
          unread: s.unread,
          latest: s.latest,
          hints: s.hints
      }
    end
  end

  # The user has pressed a button, so no model has to read the reply. But if they've also written something that
  # hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
  # decide: they're read first, and if they weren't a yes, the question is asked again.
  @spec on_pressed(Agent.t(), Agent.time(), boolean(), non_neg_integer(), State.t()) :: State.t()
  defp on_pressed(a, now, yes, turn, s) do
    case if s.question, do: if(s.question.turn == turn, do: s.question) do
      nil ->
        s

      q ->
        written = s.unread and State.question_replied?(q, s)
        s = abandon(hear(if(yes, do: "[yes]", else: "[no]"), "", nil, fresh(a, now, s)))

        cond do
          yes and written ->
            %{s | news: true}

          yes ->
            src = grant(a, now, :verified, q, s)
            %{src | news: s.due, unread: false}

          true ->
            src = shelve(a, decline(q, s))
            %{src | news: true}
        end
    end
  end

  # The user has heard a question. If they've already answered while the agent was still talking, that answer
  # is read now.
  @spec ask(Turn.t(), Fact.t(), State.t()) :: State.t()
  defp ask(t, f, s) do
    q = %Question{turn: t.id, text: t.text, fact: f.name, inputs: t.inputs, roots: t.roots}
    s = %{s | asked: s.asked ++ [q]}

    cond do
      not last?(t.id, s) ->
        s

      State.question_replied?(q, s) ->
        src = abandon(s)
        %{src | question: q, news: true, unread: true}

      true ->
        %{s | question: q}
    end
  end

  # The user has heard all of a line or, if `all` isn't set, the part up to its last value. The text of `t` is
  # what they heard.
  @spec reached(Agent.t(), Agent.time(), Turn.t(), boolean(), State.t()) :: State.t()
  defp reached(a, now, t, all, s) do
    case if t.line, do: Agent.find(a, t.line) do
      nil ->
        s

      f ->
        case f.how do
          {:confirm, _} ->
            ask(t, f, s)

          {:say, _} ->
            if all and State.current?(t.inputs, s.known) do
              %{
                s
                | known:
                    State.learn(s.known, %Known{
                      fact: f.name,
                      value: %Value{data: "true", text: "told"},
                      trust: :verified,
                      inputs: t.inputs,
                      since: now
                    })
              }
            else
              s
            end

          _ ->
            s
        end
    end
  end

  # The user has heard this turn. Turns never overlap, so everything before it has been played as well.
  @spec on_heard(Agent.t(), Agent.time(), non_neg_integer(), State.t()) :: State.t()
  defp on_heard(a, now, id, s) do
    case Enum.find(s.talk, fn t -> t.id == id and t.hearing == :saying end) do
      nil ->
        s

      t ->
        before = Enum.take_while(s.talk, &(&1.id != id))

        reached(a, now, t, true, %{
          s
          | talk:
              Enum.map(s.talk, fn x ->
                if x.hearing == :saying and (x.id == id or Enum.any?(before, &(&1.id == x.id))) do
                  %{x | hearing: :heard}
                else
                  x
                end
              end),
            missed: 0
        })
    end
  end

  # If the user has heard none of the model's words, they haven't been asked anything either.
  @spec unasked(Turn.t(), String.t(), State.t()) :: State.t()
  defp unasked(t, text, s) do
    if t.own and text == "", do: %{s | recheck: [], sought: []}, else: s
  end

  # The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
  # because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
  # said, because there would be a gap in it.
  @spec on_cut(Agent.t(), Agent.time(), non_neg_integer(), String.t(), State.t()) :: State.t()
  defp on_cut(a, now, id, text, s) do
    case Enum.find(s.talk, fn t -> t.id == id and t.hearing == :saying end) do
      nil ->
        s

      t ->
        through = Prelude.has?(text, t.core)

        theirs =
          s.talk
          |> Enum.reverse()
          |> Enum.take_while(&(&1.id != id))
          |> Enum.any?(&(&1.who == :person))

        s = %{
          s
          | talk:
              if(text == "",
                do: Enum.reject(s.talk, fn x -> x.id == id and x.hearing == :saying end),
                else:
                  Enum.map(s.talk, fn x ->
                    if x.id == id and x.hearing == :saying,
                      do: %{x | text: text, hearing: :cut},
                      else: x
                  end)
              ),
            receipts: if(t.receipt and not through, do: s.receipts ++ [t], else: s.receipts),
            unanswered: s.unanswered or text == ""
        }

        s = untold([id], if(through, do: reached(a, now, %{t | text: text}, false, s), else: s))
        s = unasked(t, text, s)

        cond do
          not s.person ->
            broke = if s.thought, do: State.turn_of?(t, s.thought.id), else: false

            s = %{
              s
              | thought:
                  if(s.thought, do: if(broke, do: %{s.thought | muted: true}, else: s.thought)),
                missed: s.missed + 1
            }

            cond do
              theirs ->
                s

              not (s.unread and not broke) ->
                resume(a, now, t, s)

              t.own ->
                src = drop_thought(s)
                %{src | news: true, due: true}

              true ->
                s
            end

          t.own and text == "" ->
            %{s | news: true, due: true}

          true ->
            s
        end
    end
  end

  # An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
  # application now says something else, it isn't done again, because the act itself may have caused that. The
  # request stays open only if the user gave other values that weren't for something else. If they seem to have asked
  # for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
  # date, and so is their choice, unless they've chosen something else by now.
  @spec finish(Agent.t(), Agent.time(), Fact.t(), Work.t(), Run.t(), Value.t(), State.t()) ::
          State.t()
  defp finish(a, now, f, w, r, value, s) do
    theirs =
      Enum.reject(Plan.lasting(a, r.roots), fn i ->
        if g = Agent.find(a, i.fact), do: Agent.fact_guessed?(g), else: false
      end)

    same = State.undisturbed?(theirs, s.known)
    over = same or (r.past and not r.again)

    known =
      if same do
        State.learn(s.known, %Known{
          fact: f.name,
          value: value,
          trust: :verified,
          inputs: theirs,
          since: now,
          firm: true
        })
      else
        s.known
      end

    done =
      if w2 = if(g = Agent.find(State.agent_speaking(a, s.known), f.name), do: Agent.fact_work(g)) do
        w2.done
      else
        w.done
      end

    tongue = State.agent_spoken(a, s.known)
    old = Agent.work_outdates(w, a)

    chosen =
      for g <- a.facts,
          Enum.any?(old, &Agent.fact_picks_from?(g, &1)) and
            Enum.any?(r.inputs, fn i ->
              i.fact == g.name and
                Enum.any?(s.known, fn k -> k.fact == g.name and k.value.data == i.value.data end)
            end) do
        g.name
      end

    all = r.inputs ++ [%Input{fact: f.name, value: value, trust: :verified}]

    stale =
      Enum.reject(old, fn x ->
        if g = Agent.find(a, x), do: Agent.fact_supplied?(g), else: false
      end)

    s = %{
      s
      | known: State.retire(known, stale ++ chosen),
        wants: if(over, do: Enum.filter(s.wants, &(&1 != f.name)), else: s.wants),
        runs:
          Enum.filter(s.runs, fn x -> x.aside or Agent.act?(a, x.fact) or x.fact not in old end),
        deeds: s.deeds ++ [%Deed{fact: f.name, inputs: r.inputs, value: value, since: now}],
        receipts:
          if(done == [],
            do: s.receipts,
            else:
              s.receipts ++
                [
                  %Turn{
                    text: State.fill(tongue, done, all),
                    core: State.fill(tongue, State.gist(done), all),
                    receipt: true
                  }
                ]
          )
    }

    if same and r.again do
      src = doubt(f.name, s)
      %{src | news: true, due: true}
    else
      s
    end
  end

  # The result of a what-if, as the model is told.
  @spec aside_line(Agent.t(), String.t() | nil, Run.t(), String.t()) :: String.t()
  defp aside_line(a, tongue, r, result) do
    "#{r.fact} with " <>
      Enum.join(
        for i <- r.inputs, not Agent.secret?(a, i.fact) and not Agent.confirm?(a, i.fact) do
          Agent.value_text_in(i.value, tongue)
        end,
        ", "
      ) <> ": #{result}"
  end

  # Whether this is a lookup for something the user said, and isn't only there for an act in `always` that
  # runs in the background.
  @spec run_about?(Run.t(), Agent.t()) :: boolean()
  defp run_about?(r, a) do
    not Agent.act?(a, r.fact) and not Agent.quiet?(a, r.fact) and
      Enum.any?(r.inputs, &(&1.trust == :heard))
  end

  # Whether the act has a `done` line in the language of the conversation.
  @spec fact_closes?(Fact.t(), Agent.t(), State.t()) :: boolean()
  defp fact_closes?(f, a, s) do
    if w = if(g = Agent.find(State.agent_speaking(a, s.known), f.name), do: Agent.fact_work(g)) do
      w.done != []
    else
      false
    end
  end

  # Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
  # for work that runs in the background.
  @spec matters?(Agent.t(), State.t(), Run.t()) :: boolean()
  defp matters?(a, s, r) do
    r.aside or Plan.awaited?(a, s, r.fact) or run_about?(r, a) or
      (Agent.act?(a, r.fact) and r.fact not in a.always)
  end

  # Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
  # looked up again because something has changed in the application, and the user doesn't know about that.
  @spec expected?(Agent.t(), State.t(), Run.t()) :: boolean()
  defp expected?(a, s, r) do
    r.aside or (Agent.act?(a, r.fact) and r.fact not in a.always) or
      (Plan.awaited?(a, s, r.fact) and
         not Enum.any?(s.known, fn k -> k.fact == r.fact and s.latest < k.turn end) and
         not Enum.any?(s.failures, fn x -> x.fact == r.fact and s.latest < x.id end))
  end

  @spec run_failed(Run.t(), String.t(), boolean()) :: Failure.t()
  defp run_failed(r, reason, broke) do
    %Failure{
      id: r.id,
      fact: r.fact,
      inputs: r.inputs,
      roots: r.roots,
      reason: reason,
      broke: broke,
      aside: r.aside
    }
  end

  # The failure to remember, if application code didn't return a result.
  @spec run_failures(Run.t(), outcome()) :: [Failure.t()]
  defp run_failures(_r, {:ok, _}), do: []

  defp run_failures(r, {:no, %{reason: reason, tell: tell, stale: stale, free: free}}) do
    src = run_failed(r, reason, false)

    value = %{
      src
      | free: free,
        worded: tell != "" and not r.aside,
        stale: if(r.aside, do: [], else: stale)
    }

    [value]
  end

  defp run_failures(r, {:broke, reason}), do: [run_failed(r, reason, true)]

  # Keeps the result of a what-if until the user has heard it.
  @spec set_aside(Agent.t(), Run.t(), String.t(), State.t()) :: State.t()
  defp set_aside(a, r, result, s) do
    %{
      s
      | asides:
          Enum.reject(s.asides, fn x -> x.fact == r.fact and x.inputs == r.inputs end) ++
            [
              %Aside{
                fact: r.fact,
                inputs: r.inputs,
                text: aside_line(a, State.agent_spoken(a, s.known), r, result)
              }
            ],
        due: true
    }
  end

  # The `Step.unsure` line of an act, for when nobody can tell whether it was done.
  @spec unsure(Agent.t(), [Known.t()], Run.t()) :: [Turn.t()]
  defp unsure(a, known, r) do
    case if f = Agent.find(State.agent_speaking(a, known), r.fact), do: Agent.fact_work(f) do
      nil ->
        []

      w ->
        if r.aside or not w.act or w.unsure == [] do
          []
        else
          tongue = State.agent_spoken(a, known)

          [
            %Turn{
              text: State.fill(tongue, w.unsure, r.inputs),
              core: State.fill(tongue, State.gist(w.unsure), r.inputs),
              receipt: true
            }
          ]
        end
    end
  end

  # Application code has said no. The user hears the words in `tell`, and the facts in `stale` no longer
  # count, except for those that the application supplies, which are always up to date. If `tell` is empty, the
  # model is told the reason, so that it knows why something is gone that was known before.
  @spec turn_down(Agent.t(), Run.t(), String.t(), String.t(), [String.t()], State.t()) ::
          State.t()
  defp turn_down(a, r, reason, tell, stale, s) do
    old =
      Enum.reject(stale, fn x ->
        if g = Agent.find(a, x), do: Agent.fact_supplied?(g), else: false
      end)

    s = if tell == "" and old != [], do: set_aside(a, r, reason, s), else: s

    %{
      s
      | known: State.retire(s.known, old),
        runs:
          Enum.filter(s.runs, fn x -> x.aside or Agent.act?(a, x.fact) or x.fact not in old end),
        receipts:
          if(tell == "",
            do: s.receipts,
            else: s.receipts ++ [%Turn{text: tell, core: tell, receipt: true}]
          )
    }
  end

  # Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
  # already chosen from it, and neither does a value that is secret or the same as before.
  @spec fact_tells?(Fact.t(), Agent.t(), Value.t(), State.t(), State.t()) :: boolean()
  defp fact_tells?(f, a, value, before, after_) do
    picks = Enum.filter(a.facts, &Agent.fact_picks_from?(&1, f.name))

    not f.secret and
      not Enum.any?(before.known, fn k -> k.fact == f.name and k.value.data == value.data end) and
      (picks == [] or value.items == [] or Enum.any?(picks, &(&1.name in Plan.missing(a, after_))))
  end

  # Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
  # `was` is the state in which the lookup was still running.
  @spec found(Agent.t(), Agent.time(), Fact.t(), Run.t(), Value.t(), State.t(), State.t()) ::
          State.t()
  defp found(a, now, f, r, value, was, s) do
    same = Enum.find(s.known, fn k -> k.fact == f.name and k.value.data == value.data end)

    next =
      if State.current?(r.inputs, s.known) do
        %{
          s
          | known:
              State.learn(s.known, %Known{
                fact: f.name,
                value: value,
                trust: :verified,
                inputs: r.inputs,
                since: now,
                turn: if(same, do: same.turn, else: s.next_id)
              })
        }
      else
        s
      end

    %{
      next
      | news:
          s.news or
            (matters?(a, was, r) and
               (not Brief.their_turn?(a, next) or fact_tells?(f, a, value, s, next))),
        unanswered: s.unanswered or (expected?(a, was, r) and is_nil(same)),
        urged: s.urged and not (expected?(a, was, r) and is_nil(same))
    }
  end

  @spec on_ran(Agent.t(), Agent.time(), non_neg_integer(), outcome(), State.t()) :: State.t()
  defp on_ran(a, now, id, outcome, s) do
    case Enum.find(s.runs, &(&1.id == id)) do
      nil ->
        s

      r ->
        value = Agent.find(a, r.fact)

        looked =
          case {value, outcome} do
            {f, {:ok, _}} when not is_nil(f) ->
              not r.aside and
                (not Agent.fact_acts?(f) or (s.leaving and not r.again and fact_closes?(f, a, s)))

            {_, _} ->
              false
          end

        s2 = %{
          s
          | runs: Enum.filter(s.runs, &(&1.id != id)),
            failures: Enum.filter(s.failures, &(&1.id != id)) ++ run_failures(r, outcome),
            news: s.news or (matters?(a, s, r) and not looked),
            unanswered: s.unanswered or (expected?(a, s, r) and not looked),
            urged: s.urged and not (expected?(a, s, r) and not looked)
        }

        value = Agent.find(a, r.fact)

        case {value, outcome} do
          {f, {:ok, value2}} when not is_nil(f) ->
            if r.aside do
              set_aside(
                a,
                r,
                if(f.secret,
                  do: "known",
                  else: Agent.value_text_in(value2, State.agent_spoken(a, s2.known))
                ),
                s2
              )
            else
              case Agent.fact_work(f) do
                nil ->
                  s2

                w ->
                  if w.act,
                    do: finish(a, now, f, w, r, value2, s2),
                    else: found(a, now, f, r, value2, s, s2)
              end
            end

          {_, {:no, %{reason: reason, tell: tell, stale: stale}}} ->
            if r.aside,
              do: set_aside(a, r, reason, s2),
              else: turn_down(a, r, reason, tell, stale, s2)

          {_, _} ->
            cond do
              r.aside -> set_aside(a, r, "it could not be looked up", s2)
              r.late -> s2
              true -> %{s2 | receipts: s2.receipts ++ unsure(a, s2.known, r)}
            end
        end
    end
  end

  # How many of the user's last turns in a row the model has declined to answer.
  @spec declines(State.t()) :: non_neg_integer()
  defp declines(s) do
    length(
      s.talk
      |> Enum.reverse()
      |> Enum.filter(&(&1.who == :person))
      |> Enum.take_while(&(&1.id in s.hidden))
    )
  end

  @doc """
  Whether the conversation is waiting for application code.
  """
  @spec pending?(Agent.t(), State.t()) :: boolean()
  def pending?(a, s) do
    Enum.any?(s.runs, fn r ->
      not r.late and
        (r.aside or Plan.awaited?(a, s, r.fact) or (s.leaving and Agent.act?(a, r.fact)))
    end)
  end

  # Whether the user has no more requests, and the last thing they heard was a result.
  @spec content?(State.t()) :: boolean()
  defp content?(s) do
    not s.unread and not s.news and not s.due and s.wants == [] and
      ((t = List.last(s.talk)) != nil and t.receipt)
  end

  # There is no answer from the model. The agent says so, and nothing is changed until the user has been
  # understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
  # If the calls failed, what else the user said may still be missing. If the model declined, the user may not
  # have heard the result of the act. In these cases the model is called again.
  @spec excuse(Agent.t(), boolean(), State.t()) :: State.t()
  defp excuse(a, final, s) do
    first = s.unread
    s = %{s | unread: s.unread and is_nil(s.agreed)}

    cond do
      final and first and s.agreed != nil ->
        %{s | news: s.news or s.due}

      s.agreed != nil and pending?(a, s) ->
        s

      s.agreed != nil and s.extra < 2 and final != content?(s) ->
        %{s | news: true, extra: s.extra + 1}

      content?(s) ->
        s

      true ->
        src = apologize(a, s)
        s = %{src | news: false}

        if a.human and (4 <= s.lost or 4 <= declines(s)) do
          hand_off("the model does not answer", s)
        else
          s
        end
    end
  end

  @doc """
  How long the engine waits before it calls the model again after two failed calls, once the user has
  left.
  """
  @spec pause() :: Agent.time()
  def pause(), do: 5000

  # The model call failed. It's made once more, unless the model declined to answer. In that case the user's
  # last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
  # called again for as long as there is time.
  @spec on_lost(Agent.t(), Agent.time(), non_neg_integer(), boolean(), State.t()) :: State.t()
  defp on_lost(a, now, call, declined, s) do
    case s.thought do
      nil ->
        s

      t ->
        if t.id != call do
          s
        else
          final = declined and is_nil(t.guess)
          news = s.news

          if t.mending and is_nil(s.gone) do
            src = drop_thought(s)
            %{src | news: news}
          else
            s = drop_thought(s)

            s = %{
              s
              | hidden:
                  if(final,
                    do:
                      s.hidden ++
                        for(x <- s.talk, x.who == :person and s.latest <= x.id, do: x.id),
                    else: s.hidden
                  ),
                lost: if(declined, do: s.lost, else: s.lost + 1),
                hints: if(final, do: [], else: s.hints)
            }

            cond do
              s.gone != nil ->
                %{
                  s
                  | news: true,
                    unread: s.unread or (t.vital and not final),
                    quiet: if(s.lost < 2, do: nil, else: now + pause())
                }

              (not final and s.lost < 2) or s.person ->
                %{s | news: true}

              true ->
                excuse(a, final, %{s | news: news})
            end
          end
        end
    end
  end

  # The application has supplied another value for `f`, or taken it back. If one of the user's requests
  # depends on it, the model is called.
  @spec on_moved(Agent.t(), Fact.t(), boolean(), State.t(), State.t()) :: State.t()
  defp on_moved(a, f, same, s, next) do
    if same or not Enum.any?(s.wants, &Agent.leads?(a, Agent.depth(a), &1, f.name)) do
      next
    else
      %{next | news: true, lacked: s.lacked ++ Enum.reject(Plan.lacking(a, s), &(&1 in s.lacked))}
    end
  end

  # The application supplies the value of a `given` fact, or takes it back.
  @spec on_told(Agent.t(), Agent.time(), String.t(), Value.t() | nil, State.t()) :: State.t()
  defp on_told(a, now, fact, value, s) do
    case Agent.find(a, fact) do
      nil ->
        s

      f ->
        case {f.how, value} do
          {:given, v} when not is_nil(v) ->
            same = if k = State.look(s.known, f.name), do: if(k.value.data == v.data, do: k)

            on_moved(a, f, same != nil, s, %{
              s
              | known:
                  State.learn(s.known, %Known{
                    fact: f.name,
                    value: v,
                    trust: :verified,
                    since: now,
                    turn: if(same, do: same.turn, else: s.next_id)
                  })
            })

          {:given, nil} ->
            on_moved(a, f, is_nil(State.look(s.known, f.name)), s, %{
              s
              | known: State.forget(s.known, [f.name])
            })

          {_, _} ->
            s
        end
    end
  end

  @spec last_words() :: Agent.time()
  defp last_words(), do: 30000

  # The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
  # the host still reports what they had said so far.
  @spec depart(Agent.time(), State.t()) :: State.t()
  defp depart(limit, s) do
    s = %{s | gone: limit}
    s = if audible?(s), do: withdraw(s), else: s
    %{s | news: s.news or (s.unread and is_nil(s.thought)), quiet: nil}
  end

  # Once the user has left, a model call is only useful for noting what they said, and there is a time limit
  # for that. The question whether they really want to leave is dropped.
  @spec wane(Agent.time(), State.t()) :: State.t()
  defp wane(now, s) do
    case s.gone do
      nil ->
        s

      limit ->
        if limit <= now do
          src = abandon(s)
          %{src | over: true}
        else
          s = %{s | refused: Enum.filter(s.refused, &(&1 != Brief.too_early()))}

          if s.thought == nil or
               (s.thought.vital and not (s.thought.noted and is_nil(s.thought.notes))) do
            s
          else
            abandon(s)
          end
        end
    end
  end

  @spec absorb(Agent.t(), Agent.time(), event(), State.t()) :: State.t()
  defp absorb(a, now, :begin, s) do
    utter(%Turn{text: State.agent_speaking(a, s.known).opening}, calm(a, now, s))
  end

  defp absorb(_a, _now, :speaking, s) do
    s =
      if s.gone do
        s
      else
        src = drop_guesses(drop_thought(s))
        %{src | person: true, owed: nil, quiet: nil}
      end

    if audible?(s), do: %{s | out: s.out ++ [:hush]}, else: s
  end

  defp absorb(a, now, {:maybe, %{text: text, plain: plain}}, s) do
    if s.gone, do: s, else: on_maybe(a, now, text, plain, s)
  end

  defp absorb(a, now, {:said, %{text: text, plain: plain, seen: seen}}, s) do
    on_said(a, now, text, plain, seen, s)
  end

  defp absorb(a, now, {:pressed, %{yes: yes, turn: turn}}, s) do
    on_pressed(a, now, yes, turn, s)
  end

  defp absorb(a, now, {:heard, id}, s), do: on_heard(a, now, id, s)
  defp absorb(a, now, {:cut, %{id: id, text: text}}, s), do: on_cut(a, now, id, text, s)
  defp absorb(_a, _now, {:spoke, %{call: call, text: text}}, s), do: on_spoke(call, text, s)

  defp absorb(a, now, {:read, %{call: call, reading: reading}}, s) do
    on_read(a, now, call, reading, s)
  end

  defp absorb(a, now, {:noted, %{call: call, notes: notes}}, s) do
    on_noted(a, now, call, notes, s)
  end

  defp absorb(a, now, {:sensed, %{lookout: id, found: found}}, s) do
    on_sensed(a, now, id, found, s)
  end

  defp absorb(a, now, {:thought, call}, s), do: on_thought(a, now, call, s)

  defp absorb(a, now, {:lost, %{call: call, declined: declined}}, s) do
    on_lost(a, now, call, declined, s)
  end

  defp absorb(a, now, {:ran, %{run: id, outcome: outcome}}, s) do
    on_ran(a, now, id, outcome, s)
  end

  defp absorb(a, now, {:told, %{fact: fact, value: value}}, s) do
    on_told(a, now, fact, value, s)
  end

  defp absorb(_a, _now, {:finish, text}, s) do
    s = utter(%Turn{text: text}, abandon(s))
    %{s | over: true, out: s.out ++ [:leave]}
  end

  defp absorb(_a, now, {:gone, at_once}, s) do
    cond do
      at_once -> depart(now, s)
      s.gone != nil -> s
      true -> depart(now + last_words(), s)
    end
  end

  defp absorb(_a, now, :resumed, s) do
    s = %{s | gone: if(s.gone, do: now + last_words())}
    v = drop_thought(s)

    %{
      v
      | runs: Enum.map(v.runs, &%{&1 | since: now}),
        lookouts: Enum.map(v.lookouts, &%{&1 | since: now}),
        news: v.news or s.thought != nil,
        owed: nil,
        quiet: nil
    }
  end

  defp absorb(_a, _now, :tick, s), do: s

  # Removes everything that has expired.
  @spec expire(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp expire(a, now, s) do
    %{
      s
      | known:
          Enum.filter(s.known, fn k ->
            if d = if(f = Agent.find(a, k.fact), do: f.lasts), do: now <= k.since + d, else: true
          end)
    }
  end

  @doc """
  The time at which the engine stops waiting for this run.
  """
  @spec run_due(Run.t(), Agent.t()) :: Agent.time()
  def run_due(r, a) do
    r.since +
      (if(w = if(f = Agent.find(a, r.fact), do: Agent.fact_work(f)), do: w.limit) || a.pace.limit)
  end

  # Stops waiting for anything that takes too long: application code, checks for `Step.watch` facts, and the
  # model.
  @spec overdue(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp overdue(a, now, s) do
    late = Enum.filter(s.runs, fn r -> not r.late and run_due(r, a) <= now end)

    s =
      if late == [] do
        s
      else
        %{
          s
          | runs:
              Enum.map(s.runs, fn r -> if run_due(r, a) <= now, do: %{r | late: true}, else: r end),
            failures: s.failures ++ Enum.map(late, &run_failed(&1, "it took too long", true)),
            receipts: s.receipts ++ Enum.flat_map(late, &unsure(a, s.known, &1)),
            news: s.news or Enum.any?(late, &matters?(a, s, &1)),
            unanswered: s.unanswered or Enum.any?(late, &expected?(a, s, &1)),
            urged: s.urged and not Enum.any?(late, &expected?(a, s, &1))
        }
      end

    s =
      late
      |> Enum.filter(& &1.aside)
      |> Enum.reduce(s, fn r, s2 -> set_aside(a, r, "it took too long", s2) end)

    slow = Enum.filter(s.lookouts, fn w -> not w.late and w.since + a.pace.watch <= now end)

    s =
      if slow == [] do
        s
      else
        proceed(a, now, %{
          s
          | lookouts:
              Enum.map(s.lookouts, fn w ->
                if w.since + a.pace.watch <= now, do: %{w | late: true}, else: w
              end),
            out: s.out ++ Enum.map(slow, &{:missed, &1.id})
        })
      end

    case s.thought do
      nil -> s
      t -> if t.since + a.pace.limit <= now, do: on_lost(a, now, t.id, false, s), else: s
    end
  end

  @doc """
  Whether there are still results to come about what the user said, so that it's too early to answer.
  """
  @spec coming?(Agent.t(), State.t()) :: boolean()
  def coming?(a, s) do
    pending?(a, s) or Enum.any?(s.runs, fn r -> not r.late and run_about?(r, a) end)
  end

  # Breaks the silence with a `wait` line or a filler. That isn't an answer, so the user still gets one
  # later.
  @spec filler(Agent.t(), State.t()) :: State.t()
  defp filler(a, s) do
    s = %{s | owed: nil}

    untold =
      Enum.find(s.runs, fn r ->
        not r.told and not r.late and not r.aside and Plan.awaited?(a, s, r.fact) and
          State.fill(
            State.agent_spoken(a, s.known),
            if(
              w =
                if(f = Agent.find(State.agent_speaking(a, s.known), r.fact),
                  do: Agent.fact_work(f)
                ),
              do: w.wait,
              else: []
            ),
            r.inputs
          ) != ""
      end)

    next =
      case untold do
        nil ->
          fillers = State.agent_speaking(a, s.known).fillers

          text =
            fillers |> Enum.drop(Prelude.remainder(s.filled, length(fillers))) |> List.first() ||
              ""

          src = utter(%Turn{text: text}, s)
          %{src | fillers: s.fillers + 1, filled: s.filled + 1}

        r ->
          tell_wait(a, r, s)
      end

    %{next | unanswered: s.unanswered}
  end

  # Nobody has said anything for a while, so the model checks in, or says goodbye.
  @spec nudge(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp nudge(a, now, s) do
    think(a, now, nil, "", %{
      s
      | quiet: nil,
        nudged: s.nudged + 1,
        lull: true,
        leaving: a.pace.nudges <= s.nudged
    })
  end

  @doc """
  Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
  answer.
  """
  @spec owing?(Agent.t(), State.t()) :: boolean()
  def owing?(a, s) do
    s.unanswered and not s.patient and not awaiting?(a, s) and not Brief.their_turn?(a, s)
  end

  # Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
  # its `fallback` and doesn't hang up yet, because the user may want to continue. If it has no `fallback`,
  # there's no reason to wait.
  # 
  # When the agent hangs up, something that the user said may still not have been checked for `Step.watch` facts, because
  # the checks have failed so far. Then the conversation isn't over yet. The host reports `gone`, and there's some
  # time left to check it.
  @spec idle(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp idle(a, now, s) do
    cond do
      owing?(a, s) and not unheard?(s) and State.agent_speaking(a, s.known).fallback != "" ->
        src = apologize(a, s)
        %{src | leaving: false}

      s.leaving ->
        %{s | over: s.lookouts == [], out: s.out ++ [:leave]}

      a.pace.quiet == 0 ->
        s

      true ->
        case s.quiet do
          nil ->
            slow =
              s.patient or
                Enum.any?(Plan.missing(a, s), fn x ->
                  if f = Agent.find(a, x), do: f.slow, else: false
                end)

            %{s | quiet: now + if(slow, do: 4 * a.pace.quiet, else: a.pace.quiet)}

          due ->
            if due <= now, do: nudge(a, now, s), else: s
        end
    end
  end

  # Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
  # say anything, even if the model call isn't over yet.
  @spec watch(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp watch(a, now, s) do
    cond do
      s.person or audible?(s) or (s.thought != nil and asking?(a, s) and settled?(s)) or
          (s.thought != nil and s.thought.mending) ->
        s

      s.thought != nil or
          (not asking?(a, s) and (pending?(a, s) or (s.unanswered and coming?(a, s)))) ->
        case s.owed do
          nil -> %{s | owed: now + a.pace.again * max(1, s.fillers)}
          due -> if due <= now, do: filler(a, s), else: s
        end

      true ->
        idle(a, now, %{s | owed: nil})
    end
  end

  # The next time at which something has to happen. Times that have already passed are left out: they've been
  # dealt with, or are waiting for something else.
  @spec alarm(Agent.t(), Agent.time(), State.t()) :: Agent.time() | nil
  defp alarm(a, now, s) do
    (List.wrap(s.owed) ++
       List.wrap(s.quiet) ++
       List.wrap(s.gone) ++
       for(r <- s.runs, not r.late, do: run_due(r, a)) ++
       for(w <- s.lookouts, not w.late, do: w.since + a.pace.watch) ++
       Enum.map(List.wrap(s.thought), &(&1.since + a.pace.limit)))
    |> Enum.filter(&(now < &1))
    |> Enum.reduce(nil, fn t, soonest -> min(t, soonest || t) end)
  end

  # Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
  # said something in the meantime. The number of calls is limited, because every note can lead to more news.
  @spec curious?(Agent.t(), State.t()) :: boolean()
  defp curious?(a, s) do
    s.news and is_nil(s.thought) and not s.person and (s.calls < 8 or Plan.arrived(a, s) != []) and
      (s.unread or (not awaiting?(a, s) and not coming?(a, s)))
  end

  # Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
  # has nothing to say or do either.
  @spec forgotten?(Agent.t(), State.t()) :: boolean()
  defp forgotten?(a, s) do
    owing?(a, s) and not s.urged and not s.news and is_nil(s.thought) and not s.person and
      not audible?(s) and not coming?(a, s)
  end

  # The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
  # soon as there's nothing left to do about what the user said.
  @spec wind_up(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp wind_up(a, now, s) do
    s = %{s | owed: nil}
    running = Enum.any?(s.runs, fn r -> not r.aside and (not r.late or Agent.act?(a, r.fact)) end)
    asks = s.news and is_nil(s.thought) and s.calls < 8 and untaken?(a, s)

    cond do
      s.person ->
        s

      asks and (s.unread or not running) and (s.quiet == nil or s.quiet <= now) ->
        think(a, now, nil, "", %{s | quiet: nil})

      asks or running or s.thought != nil or s.lookouts != [] ->
        s

      true ->
        %{s | over: true}
    end
  end

  # What to do next while the user is still there.
  @spec attend(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp attend(a, now, s) do
    s = if Brief.balked?(a, s), do: %{s | unanswered: true}, else: s
    s = if forgotten?(a, s), do: %{s | news: true, urged: true}, else: s
    s = if curious?(a, s), do: think(a, now, nil, "", s), else: s
    watch(a, now, s)
  end

  @spec rest(Agent.t(), Agent.time(), State.t()) :: State.t()
  defp rest(a, now, s) do
    s = if s.gone, do: wind_up(a, now, s), else: attend(a, now, s)

    if s.over do
      s
    else
      if t = alarm(a, now, s), do: %{s | out: s.out ++ [{:wake, t}]}, else: s
    end
  end

  @spec step(Agent.t(), Agent.time(), event(), State.t()) :: State.t()
  def step(a, now, e, s) do
    s = %{s | out: []}

    if s.over do
      case e do
        {:ran, %{run: id, outcome: outcome}} -> on_ran(a, now, id, outcome, s)
        _ -> s
      end
    else
      s = wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s))))

      if s.over do
        s
      else
        s = give_up(a, s)

        rest(
          a,
          now,
          drive(a, now, 3 * length(a.facts) + length(s.receipts) + length(s.wants) + 4, s)
        )
      end
    end
  end
end
