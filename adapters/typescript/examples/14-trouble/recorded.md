# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- trouble --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.3 s (p95), over 27 replies.

## books a taxi

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Robin, the AI dispatcher. Where can we pick you up?
them: Hi, I need a taxi at 12 Elm Street as soon as possible.
model: Got it, 12 Elm Street. Let me check when a taxi can be there for you.  (after 0.6 s)
code: cars: in 5 minutes, in 20 minutes
model: We have taxis available in 5 minutes or in 20 minutes. Which time works for you?
them: In five minutes, please.
model: In 5 minutes, got it.  (after 0.6 s)
engine: A taxi at 12 Elm Street, in 5 minutes. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's on its way.  (after 2.8 s)
them: Great, thank you. Goodbye.
model: Thank you for choosing Yellow Cabs. Have a great day! Goodbye.  (after 0.9 s)
engine: (ends the conversation)
```

## says so if the booking fails halfway

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Robin, the AI dispatcher. Where can we pick you up?
them: Hi, I need a taxi at 12 Elm Street as soon as possible.
model: I can check available taxi times for 12 Elm Street.  (after 1.1 s)
code: cars: in 5 minutes, in 20 minutes
model: We have a cab available in 5 minutes or in 20 minutes. Which time works for you?
them: The 5-minute one works, please.
model: Got it, 5 minutes.  (after 0.7 s)
engine: A taxi at 12 Elm Street, in 5 minutes. Shall I book it?
them: Yes, please book it.
code: book: error, something went wrong
engine: I'm sorry, the connection broke off, and I can't tell whether your taxi was booked.  (after 0.9 s)
model: I can connect you with a colleague to check your booking.
engine: (hands over to a person: they need a person)
```

## does not leave them waiting if the lookup is slow

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Robin, the AI dispatcher. Where can we pick you up?
them: Hi, I need a taxi at 12 Elm Street.
model: 12 Elm Street, got it. When would you like the taxi?  (after 1.1 s)
them: As soon as possible, please. When can it get here?
model: I will check when a cab can be at 12 Elm Street for you.  (after 0.8 s)
engine: I'm checking which cars are near you.
model: Checking available cars took too long and we cannot try it again right now. Would you like me to connect you with a person to help you?
them: Yes, please connect me to a person.
model: I will get someone to help you right away. Hold on a moment.  (after 0.5 s)
engine: (hands over to a person: they need a person)
```
