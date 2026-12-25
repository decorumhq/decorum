# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- salon --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.3 s (p95), over 40 replies.

## offers another time if somebody was faster

Passed 2 of 3 times.

```text
engine: Hi, this is Robin, the salon's AI assistant. What can we do for your hair?
them: Hi, I'd like to get a haircut on Thursday at 3 PM.
model: I can certainly help you book a haircut for Thursday at 3 PM! May I please have your name?  (after 1.0 s)
code: services: haircut for $45, color for $90
code: times: Thursday at 3 PM, Thursday at 5 PM, Friday at 10 AM
them: My name is Kim.
model: Thanks, Kim!  (after 1.0 s)
engine: A haircut for $45, Thursday at 3 PM, for Kim. If you do not come and do not cancel, it costs $20. Shall I book it?
them: Yes, please book it.
code: book: no, somebody else has just taken that time
engine: I'm sorry, somebody has just taken that time.  (after 0.8 s)
code: times: Thursday at 5 PM, Friday at 10 AM
model: Oh no, that slot is gone! The available times for your haircut are Thursday at 5 PM or Friday at 10 AM. Which one works best for you?
them: Thursday at 5 PM works for me.
model: Thursday at 5 PM, got it.  (after 0.8 s)
engine: A haircut for $45, Thursday at 5 PM, for Kim. If you do not come and do not cancel, it costs $20. Shall I book it?
them: Yes, please book that.
code: book: done
engine: It's booked. See you Thursday at 5 PM!  (after 0.7 s)
them: Great, thank you! Bye.
model: You are very welcome! Have a wonderful day!  (after 1.0 s)
engine: (ends the conversation)
```

## books for a friend as well

Passed 3 of 3 times.

```text
engine: Hi, this is Robin, the salon's AI assistant. What can we do for your hair?
them: Hi, I'd like to book a haircut for this Thursday at 3 PM.
model: I can help book that haircut for Thursday at 3 PM! May I please have your name?  (after 0.9 s)
code: services: haircut for $45, color for $90
code: times: Thursday at 3 PM, Thursday at 5 PM, Friday at 10 AM
them: My name is Kim.
model: Thanks, Kim.  (after 0.9 s)
engine: A haircut for $45, Thursday at 3 PM, for Kim. If you do not come and do not cancel, it costs $20. Shall I book it?
them: Yes, please book it. I also need to book a haircut for my friend Lou on Thursday at 5 PM.
code: book: done
engine: It's booked. See you Thursday at 3 PM!  (after 0.7 s)
model: What time would Lou like for their haircut?
code: times: Thursday at 5 PM, Friday at 10 AM
model: Got it, Thursday at 5 PM works for Lou's haircut.
engine: A haircut for $45, Thursday at 5 PM, for Lou. If you do not come and do not cancel, it costs $20. Shall I book it?
them: Yes, please book it. Thanks, goodbye!
code: book: done
engine: It's booked. See you Thursday at 5 PM!  (after 0.9 s)
model: You are all set. Have a wonderful day, goodbye!
engine: (ends the conversation)
```

## says so if nobody can tell whether it was booked

Passed 3 of 3 times.

```text
engine: Hi, this is Robin, the salon's AI assistant. What can we do for your hair?
them: Hi, I'd like to get a haircut on Thursday at 3 PM.
model: I can help with a haircut on Thursday at 3 PM! Who will this appointment be for?  (after 1.0 s)
code: services: haircut for $45, color for $90
code: times: Thursday at 3 PM, Thursday at 5 PM, Friday at 10 AM
them: It's for Kim.
model: Thanks, Kim!  (after 0.6 s)
engine: A haircut for $45, Thursday at 3 PM, for Kim. If you do not come and do not cancel, it costs $20. Shall I book it?
them: Yes, please book it.
code: book: error, something went wrong
engine: I'm sorry, our calendar does not answer, so I can't tell whether that was booked. Please call us before you come.  (after 1.0 s)
model: I am so sorry about that glitch! Is there anything else I can help you with today?
them: Do I have the visit now or not?
model: We can't tell right now if the booking went through or not because of that calendar glitch. Please give us a call before you come to double-check. Is there anything else I can do for you?  (after 1.1 s)
them: Alright, goodbye.
model: Have a wonderful day, Kim! Bye!  (after 0.9 s)
engine: (ends the conversation)
```
