# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- notices --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.2 s (p95), over 17 replies.

## says the notice first, and then the rates

Passed 3 of 3 times.

```text
engine: Riverside Credit Union, this is Robin, the AI assistant. How can I help?
them: Hi, I'd like to know what a $3,000 loan would cost me a year in interest, in percent?
model: I can look up our interest rates for personal loans for you. Would you like me to check those rates?  (after 0.8 s)
them: Yes, please check that for me.
model: I will look up our current interest rates for personal loans now.  (after 1.0 s)
engine: Before I tell you our rates: this is general information and not an offer. Your own rate depends on a credit check.
model: Our current interest rate for personal loans up to $5,000 is 7.9 percent a year.
them: Thanks. What do I have to bring along to apply?
model: To apply for a personal loan, you will need to bring an ID and your last three pay stubs to a branch.  (after 0.7 s)
them: That's all I needed. Thanks, goodbye.
model: You are very welcome! Have a wonderful day.  (after 0.8 s)
engine: (ends the conversation)
```

## says no notice to those who do not ask for rates

Passed 3 of 3 times.

```text
engine: Riverside Credit Union, this is Robin, the AI assistant. How can I help?
them: When are you open?
model: We are open Monday through Friday, from 9 AM to 5 PM. What can I do for you today?  (after 1.0 s)
them: Thanks, bye.
model: You are welcome. Have a wonderful day!  (after 0.7 s)
engine: (ends the conversation)
```
