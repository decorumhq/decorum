---
title: Asking
description: Ask users for names, numbers, dates, phone numbers and choices. Check the values, make answers optional and give people time to find them.
order: 21
---

Use `ask` for anything the user has to tell you. The option `as` says what kind of value you expect:

```ts
import { act, agent, ask, date, number, oneOf, phone, type Kind } from "decorum-ai";

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });
const area = ask("where they want to sit", { as: oneOf("garden", "bar", "window") });
const mobile = ask("a mobile number for the confirmation", { as: phone });

const book = act("book a table", {
  needs: { guests, day, area, mobile },
  confirm: "A table for {guests} on {day}, {area}, and the confirmation goes to {mobile}. Is that right?",
  do: async (booking) => console.log("book", booking),
});

export default agent({ role: "You are Robin, the AI host of Trattoria Verde.", can: { book } });
```

You don't write the questions. The engine tells the model what's missing, and the model asks for it in its own words,
one or two things at a time. If the user mentions the day before being asked, it's noted.

For every value, the model has to quote what the user said, and the engine checks that they really said it.

## Kinds

Without `as`, any text is accepted. These are the kinds you can use:

| Kind | Your code gets | The agent says |
|---|---|---|
| `text` | what the user said | the same |
| `number` | `1250.5` | 1250.5 |
| `yesNo` | `true` or `false` | yes, no |
| `yesNoAs("it is faulty", "it works")` | `true` or `false` | your words, which can be different for each language |
| `oneOf("garden", "bar")` | one of these strings, as a union type | the same |
| `date`, `dateIn("de-DE")` | `"2027-01-14"` | Thursday, January 14, 2027 |
| `time`, `timeIn("de-DE")` | `"18:30"` | 6:30 PM |
| `digits(6)` | `"012345"` | 0 1 2 3 4 5 |
| `phone`, `phoneIn("+1")` | `"+13125550100"` | 312-555-0100 |
| `email` | the address | the same |

A `yesNo` only meets a need if the answer was yes. If your code can handle a no as well, write
[`answered(fact)`](../concepts/needs.md#conditions).

A value that doesn't fit isn't noted. The model is told what's wrong and sorts it out with the user.

Numbers are read strictly. `1,250.50` is fine, but `12,50` is refused because the comma could mean two things.

`oneOf` is for a few values that never change. If your code produces the list, use a
[`pick`](looking-things-up.md#lists-to-choose-from).

### Phone numbers

`phone` needs the country code, and the model may have to ask for it. If most of your users are in one country, use
`phoneIn` with its code. With `phoneIn("+1")`, "312 555 0100" is enough, and users can still give a number from another
country with its own code.

If a digit is missing, the number is refused and the model is told how many digits it has. A number with more digits
than the user said is refused as well. For "555 0144", the model has to ask for the area code and can't fill it in
itself.

### Dates

The model writes a day as `2027-01-15`. Models are bad at counting days, so the prompt lists the next fourteen with
their weekdays. The model can write the weekday too. If it doesn't match, the date is refused and the model is told why,
for example "2027-01-15 is a Friday, not a Thursday".

"The fifth" can still end up in the wrong month. Put the date in the `confirm` line, so that the user hears it in full
with the weekday.

### Custom kinds

You can write your own `Kind`. `hint` tells the model how to write the value, and `read` turns that into a value for
your code and a text to say aloud:

```ts
const dollars: Kind<number> = {
  hint: "an amount in dollars, like 1250 or 12.50",
  read(written) {
    if (!/^\d+(\.\d\d)?$/.test(written)) return undefined; // Then the model reads the hint again.
    if (Number(written) > 5000) return { problem: "nobody can pay more than $5000 at once" };
    return { value: Number(written), text: `$${written}` };
  },
};

const deposit = ask("how much they want to pay today", { as: dollars });
```

`read` gets what the model wrote, which isn't always what the user said. If it returns `undefined` or a `problem`,
nothing is noted. Return a `problem` when the hint alone doesn't tell the model what's wrong.

In an agent with [several languages](../concepts/languages.md), `read` is called once per language so that you can
return a text for each. The language is the second argument, and your code gets the value from the call for the language
the user is speaking. The third argument is the quote, which has the words the model took the value from, in lower case
and without punctuation.

To check a value against your own data, such as an order number, ask for it as text and look it up.

## Optional answers

With `optional`, users can say that they have nothing to give, or that they'd rather not tell you. Your code then gets
`null`.

```ts
const allergies = ask("whether there is an allergy that the kitchen should know of", { optional: "no allergies" });
const occasion = ask("what they are celebrating", { optional: "no occasion", unasked: true });
```

- The text is what your lines say instead of the value, as in "A table for 4, no allergies."
- `optional: true` only works for a fact that none of your lines use. The `confirm` line of an act has to mention
  everything the user told you, so if an act like that needs the fact, give it a text.
- Users can leave something out before they're asked, for example with "Just a table for four, no allergies." The model
  can't decide this for them. It has to quote the words they said it in, and until then it asks.
- The agent asks at most twice. If there's still no answer after that, or if the conversation ends first, it counts as
  left out.
- With `unasked`, the agent never asks. If the user mentions it, it's noted.
- If the user gives the value later, it counts from then on. Anything based on the missing answer is out of date,
  including a yes. If they mention the value while saying yes, the agent asks again with the value in the question.

## Answers that take a while

It takes time to find a code in an email or a number on the back of a router. With `slow: true`, the agent waits [four
times as long](../concepts/time-and-silence.md#when-the-user-is-silent) before it checks in:

```ts
const serial = ask("the serial number on the back of the device", { slow: true });
```

## What the model works out

Use `infer` for things the user doesn't say directly, such as a category or a summary. It takes the same kinds as `ask`
and doesn't need a quote:

```ts
import { infer } from "decorum-ai";

const topic = infer("what their problem is about", { as: oneOf("billing", "delivery", "other") });
const summary = infer("what they need, in one sentence");
```

If something needs an `infer`, you're relying on the model's judgment. Use `ask` for anything that has to come from the
user.

## More options

These work for every `ask`:

- `needs` can tie an answer to another one, so that a new problem [needs a new
  solution](../concepts/needs.md#answers-that-depend-on-another-answer).
- `lasts` makes an answer [expire](../concepts/time-and-silence.md#what-expires) after some time.
- `secret` tells the model that a value is known, but [not what it is](../concepts/trust-and-secrets.md#secret-values).

## Next

- [Looking things up](looking-things-up.md): check what the user said, and offer lists to choose from.
- [Acting](acting.md): do something with the answers.
