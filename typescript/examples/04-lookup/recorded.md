# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- lookup --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.2 s (p95), over 12 replies.

## finds an order

Passed 3 of 3 times.

```text
engine: Hi, this is Robin, the bookshop's AI assistant. What can I do for you?
them: Where's my order? The number is A-1001.
model: I can check that for you right away.  (after 1.0 s)
code: order: on its way, arrives on Thursday
model: Your order A-1001 is on its way and arrives on Thursday.
them: (leaves)
```

## helps if the number is wrong

Passed 3 of 3 times.

```text
engine: Hi, this is Robin, the bookshop's AI assistant. What can I do for you?
them: Hi, I'd like to know when my book is going to arrive. My order number is A-1020.
model: Hello. I can check on your order for you.  (after 1.0 s)
code: order: no, there is no order with that number
model: I could not find an order with the number A-1020. Could you please check the order number and tell me it again?
them: Let me look again. Ah, it's actually A-1002.
model: Thanks for checking that. I will look up order A-1002 for you right away.  (after 0.7 s)
code: order: waiting for one item, arrives next week
model: Your order is currently waiting for one item and is expected to arrive next week. Is there anything else I can help you with today?
them: That's all I needed to know. Thank you, goodbye.
model: You are welcome! Have a great day, goodbye.  (after 1.2 s)
engine: (ends the conversation)
```
