# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- table --record`. Another model played the user.

Time to the first words: 0.9 s (p50), 1.0 s (p95), over 29 replies.

## books a table and answers a question on the way

Passed 3 of 3 times.

```text
engine: The Lakeside Inn, this is Robin, the AI host. How can I help?
them: Hi, I'd like to book a table for four on Friday, January 8th, in the evening.
model: I can help with that table for four on Friday, January 8th. What time would you like to arrive?  (after 0.7 s)
code: tables: 6 PM, 8:30 PM
model: We have tables available at 6 PM and 8:30 PM. Which of those times works best for your evening?
them: 8:30 PM works best for us. Do you have any vegan options?
model: We have a vegan menu available every night. I will note down 8:30 PM for your booking for four on Friday, January 8th.  (after 0.8 s)
engine: A table for 4 on Friday, January 8, 2027 at 8:30 PM. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's booked. See you then!  (after 0.9 s)
model: Is there anything else I can help you with today?
them: That's all, thank you. Goodbye.
model: You are very welcome. Have a wonderful day, and goodbye!  (after 1.0 s)
engine: (ends the conversation)
```

## takes a change of the day after it has asked for the yes

Passed 3 of 3 times.

```text
engine: The Lakeside Inn, this is Robin, the AI host. How can I help?
them: Hi, I'd like to reserve a table for two on Friday, January 8th at 6 PM.
model: I can help with that table reservation for two on Friday, January 8th at 6 PM.  (after 1.0 s)
code: tables: 6 PM, 8:30 PM
model: I have noted the time as 6 PM for your reservation.
engine: A table for 2 on Friday, January 8, 2027 at 6 PM. Shall I book it?
them: Actually, I just remembered I can't do Friday. Can we make it Saturday, January 9th instead?
model: No problem, let's change that to Saturday, January 9th.  (after 0.9 s)
code: tables: 6 PM, 8:30 PM
engine: A table for 2 on Saturday, January 9, 2027 at 6 PM. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's booked. See you then!  (after 1.0 s)
model: I have reserved a table for two for Saturday, January 9th at 6 PM. Is there anything else I can help you with?
them: Thanks, that's all. Goodbye.
model: You're very welcome! Have a wonderful day.  (after 0.8 s)
engine: (ends the conversation)
```

## has no table for ten

Passed 3 of 3 times.

```text
engine: The Lakeside Inn, this is Robin, the AI host. How can I help?
them: Hi, I'd like to book a table for ten people on Friday, January 8th.
model: I can help with that table for ten on Friday, January 8th. What time would you like to come in?  (after 0.9 s)
code: tables: no, we have no table for more than eight
model: We do not have a table for more than eight people. Would you like to adjust the number of guests?
them: No, I can't change the number of guests. Thank you anyway, goodbye.
model: I understand. Thank you for considering the Lakeside Inn, and have a wonderful day!  (after 1.0 s)
engine: (ends the conversation)
```
