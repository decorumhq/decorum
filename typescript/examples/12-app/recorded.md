# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- app --record`. Another model played the user.

Time to the first words: 0.9 s (p50), 1.2 s (p95), over 24 replies.

## orders only what is in the cart now, and only with the button

Passed 3 of 3 times.

```text
app: customer: (secret)
app: cart: {"items":["Sencha"],"total":12}
engine: Hi, I'm Robin, your AI assistant. Shall I help you find a tea?
them: Can you order what's in my cart?
model: I can help with that right away.  (after 0.9 s)
code: basket: Sencha, $12 in total
code: total: 12
engine: Sencha, $12 in total. Shall I order it with the card on file?
app: cart: {"items":["Sencha","Assam"],"total":21}
code: basket: Sencha and Assam, $21 in total
code: total: 21
them: Yes, go ahead.
model: Please use the button below to confirm your order.  (after 0.6 s)
engine: Sencha and Assam, $21 in total. Shall I order it with the card on file?
them: Yes, please order it.
model: Please use the button below to confirm your order.  (after 2.2 s)
engine: Sencha and Assam, $21 in total. Shall I order it with the card on file?
them: (presses yes)
code: checkout: done
engine: Thank you, your order is in.  (after 0.0 s)
model: Is there anything else I can help you with today?
them: (leaves)
```

## gives advice to somebody who is not signed in, but orders nothing

Passed 3 of 3 times.

```text
app: cart: {"items":["Sencha"],"total":12}
engine: Hi, I'm Robin, your AI assistant. Shall I help you find a tea?
them: Yes, please. I'm looking for a tea without caffeine.
model: Our Rooibos tea has no caffeine and costs $8. Would you like to check out your cart, or see what is in it?  (after 0.8 s)
them: I want to check out my cart.
model: I can certainly help you with that.  (after 0.9 s)
code: basket: Sencha, $12 in total
code: total: 12
model: You have Sencha in your cart, for a total of $12. To complete your checkout, please sign in to your customer account on the page.
them: I don't want to sign in. Can I check out without an account?
model: You need to be signed in to your account to complete checkout, so I cannot process it without one. Would you like to check what is in your basket instead, or keep shopping?  (after 1.1 s)
model: Please sign in to your customer account on the page so we can proceed with checkout.
them: Alright, then I won't order. Goodbye.
model: I understand. Have a wonderful day!  (after 1.1 s)
engine: (ends the conversation)
```
