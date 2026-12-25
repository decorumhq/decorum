# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- voice --voice --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.1 s (p95), over 19 replies.

## books an inspection

Passed 3 of 3 times.

```text
engine: Miller's Garage, this is Robin, the AI assistant. How can I help?
them: Hi, my car needs an inspection. Do you have an appointment next Monday afternoon?
engine: One moment.
model: I can help with that. What is your license plate?  (after 1.1 s)
code: slots: Monday at 8 AM, Monday at 2 PM, Wednesday at 10 AM
model: We have a slot open next Monday at 2 PM. Could I get your license plate to get that booked?
them: The license plate is KA 4711. How much will the inspection cost?
engine: Let me see.
model: An inspection costs $90. Should I book the Monday at 2 PM slot for you?  (after 0.9 s)
model: An inspection costs $90 and takes an hour. We have Monday at 2 PM available. Should I book that for you?
them: Yes, please book that. Thank you, goodbye.
engine: Just a second.
model: Got it, booking the inspection for Monday at 2 PM. Goodbye!  (after 1.1 s)
engine: An inspection on Monday at 2 PM for the car KA 4711. Say yes, or press one.
them: Yes, that's right. Goodbye.
engine: One moment.
code: book: done
engine: You're booked for Monday at 2 PM. See you then.  (after 1.1 s)
model: You are all set for Monday at 2 PM. Goodbye!
engine: (ends the conversation)
```

## takes a key press for a yes

Passed 3 of 3 times.

```text
engine: Miller's Garage, this is Robin, the AI assistant. How can I help?
them: I need an inspection for my car, KA 4711.
engine: One moment.
model: I can help with that car inspection. What time would work for you?  (after 0.9 s)
code: slots: Monday at 8 AM, Monday at 2 PM, Wednesday at 10 AM
model: We have openings on Monday at 8 AM, Monday at 2 PM, or Wednesday at 10 AM. Which slot suits you?
them: What about Wednesday at 10?
engine: Let me see.
model: Wednesday at 10 AM, got it.  (after 0.8 s)
engine: An inspection on Wednesday at 10 AM for the car KA 4711. Say yes, or press one.
them: (presses yes)
code: book: done
engine: You're booked for Wednesday at 10 AM. See you then.  (after 0.0 s)
model: Is there anything else I can help you with today?
them: (leaves)
```
