# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- message --record`. Another model played the user.

Time to the first words: 0.9 s (p50), 1.3 s (p95), over 26 replies.

## takes a message

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Robin, the AI assistant. How can I help?
them: Hi, my kitchen faucet is dripping. Can someone call me back about fixing it?
model: I can certainly take your details so someone can call you back about the dripping faucet. Could I please have your name and phone number?  (after 1.2 s)
them: My name is Kim, and my number is 555 0142.
model: Thanks, Kim. I have your number as 555 0142.  (after 0.6 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: Yes, that's right. Thanks, bye.
code: callBack: done
engine: Thank you. You will get a call within the hour.  (after 0.7 s)
model: Have a great day, Kim. Goodbye!
engine: (ends the conversation)
```

## takes a correction after it has read the number back

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Robin, the AI assistant. How can I help?
them: Hi Robin, this is Kim. I was hoping someone could give me a call back.
model: Hello Kim. I can certainly arrange for someone to call you back. What is the best phone number to reach you at?  (after 1.3 s)
them: It's 555 0124.
model: Got it, 555 0124.  (after 0.6 s)
engine: Somebody will call Kim back on 555 0124. Is that right?
them: Oh wait, I mixed that up. It's actually 555 0142.
model: Thanks for correcting that. I have updated your number to 555 0142.  (after 1.0 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: Yes, that's right. Thank you, bye!
code: callBack: done
engine: Thank you. You will get a call within the hour.  (after 0.5 s)
model: You are all set, Kim. Have a wonderful day, goodbye!
engine: (ends the conversation)
```

## does nothing if they change their mind

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Robin, the AI assistant. How can I help?
them: Hi, I'm Kim. Can I get a callback at 555 0142?
model: Hello Kim, I can set up a call back for you at 555 0142.  (after 0.9 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: No, actually. I just managed to fix the faucet myself, so I don't need anything anymore. Thanks anyway, goodbye.
model: Glad to hear you got it fixed! Have a great day.  (after 0.8 s)
engine: (ends the conversation)
```
