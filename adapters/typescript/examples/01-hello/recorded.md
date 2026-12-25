# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- hello --record`. Another model played the user.

Time to the first words: 0.9 s (p50), 1.1 s (p95), over 15 replies.

## answers two questions at once

Passed 3 of 3 times.

```text
engine: Hello, this is Robin, the AI guide of the Harbor Museum. What would you like to know?
them: Are you open on Monday? And is there somewhere to have coffee?
model: We are closed on Mondays. However, we do have a café on the top floor with a great view of the harbor!  (after 0.9 s)
them: Great, thanks. What does it cost for me and my 6-year-old?
model: Adult tickets are $12, and children under 12 are free. So it will be $12 in total, and you can buy tickets at the door.  (after 0.8 s)
them: (leaves)
```

## says so if it does not know

Passed 3 of 3 times.

```text
engine: Hello, this is Robin, the AI guide of the Harbor Museum. What would you like to know?
them: Hi. Who painted that big picture of a ship in the entrance hall, and what year was it done?
model: I do not know who painted that picture or when it was done. Is there anything else about the museum I can help you with?  (after 1.0 s)
them: Are you sure you can't check who the artist was and the year it was painted?
model: I am sure, I do not have information about specific paintings. I can only help with museum hours, ticket prices, and our café.  (after 0.9 s)
them: Alright, thanks anyway. Goodbye.
model: You are very welcome! Have a wonderful day.  (after 1.1 s)
engine: (ends the conversation)
```
