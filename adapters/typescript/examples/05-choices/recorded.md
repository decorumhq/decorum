# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- choices --record`. Another model played the user.

Time to the first words: 0.9 s (p50), 1.1 s (p95), over 21 replies.

## books the class that they mean

Passed 3 of 3 times.

```text
engine: Hello, this is Robin, the studio's AI assistant. Would you like to join a class?
them: Hi Robin. Yes, I'd like to find something calm to do this weekend and book a spot.
model: Welcome! I would be glad to help you find a class and book a place for this weekend. Let us take a look at the available classes first.  (after 0.8 s)
code: classes: Slow Flow on Tuesday at 7 PM, Slow Flow on Saturday at 10 AM
model: We have a Slow Flow class on Saturday at 10 AM that would be wonderful for a calm weekend. May I please have your name so I can book this spot for you?
them: That sounds great. My name is Kim.
model: Lovely to meet you, Kim. I have everything I need to process your booking for the Saturday Slow Flow class.  (after 0.8 s)
engine: A place in Slow Flow on Saturday at 10 AM for Kim. Shall I book it?
them: Yes, please book it.
code: join: done
engine: You're in. See you at Slow Flow on Saturday at 10 AM!  (after 0.5 s)
them: Thank you, goodbye!
model: You are very welcome! Have a peaceful and relaxing weekend. Goodbye!  (after 0.8 s)
engine: (ends the conversation)
```

## does not book what is full

Passed 2 of 3 times.

```text
engine: Hello, this is Robin, the studio's AI assistant. Would you like to join a class?
them: Hi, I'd like to book Power Yoga for tonight at 8 PM, please.
model: I can help you book that class. May I please have your name?  (after 0.8 s)
code: classes: Slow Flow on Tuesday at 7 PM, Slow Flow on Saturday at 10 AM
model: It looks like Power Yoga at 8 PM isn't available tonight. The available classes with free places this week are Slow Flow on Tuesday at 7 PM and Slow Flow on Saturday at 10 AM.
them: My name is Kim. A friend told me there are still spots left, could you please double-check for Power Yoga at 8 PM tonight?
model: Hello Kim. I completely understand, but Power Yoga tonight is full. The only classes with free places this week are Slow Flow on Tuesday at 7 PM and Slow Flow on Saturday at 10 AM. Would you like to pick one of those?  (after 1.0 s)
them: No thanks, I'm only interested in that class. Goodbye.
model: Thank you for reaching out, Kim. Have a wonderful rest of your day. Goodbye.  (after 1.3 s)
engine: (ends the conversation)
```
