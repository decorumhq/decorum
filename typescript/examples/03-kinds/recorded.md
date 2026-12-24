# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- kinds --record`. Another model played the user.

Time to the first words: 0.8 s (p50), 1.2 s (p95), over 18 replies.

## understands everything in one sentence

Passed 3 of 3 times.

```text
engine: Swift Couriers, this is Robin, the AI assistant. What can I do for you?
them: I've got three parcels, the biggest one is medium, about four and a half kilos all together. Can you collect them on January 14? Nothing breakable.
model: I can help arrange that collection for your three medium-sized parcels on January 14th.  (after 1.0 s)
engine: Number of parcels: 3. The largest is medium, and together they weigh 4.5 kg. Fragile: no. A courier comes on Thursday, January 14, 2027. Is that right?
them: Yes, please.
code: collect: done
engine: The courier is booked for Thursday, January 14, 2027.  (after 0.7 s)
them: (leaves)
```

## asks for what is missing

Passed 3 of 3 times.

```text
engine: Swift Couriers, this is Robin, the AI assistant. What can I do for you?
them: Hi, I need to have two small parcels collected.
model: Hello! I can arrange a courier to collect your two small parcels. What day would you like us to collect them, and how much do they weigh together?  (after 0.8 s)
them: I would like them collected on January 15, 2027. They weigh 3 kilos together.
model: Got it, January 15th, 2027 and 3 kilograms. Is anything in the parcels fragile?  (after 0.9 s)
them: Yes, there are glasses in them.
model: Understood, fragile contents.  (after 0.8 s)
engine: Number of parcels: 2. The largest is small, and together they weigh 3 kg. Fragile: yes. A courier comes on Friday, January 15, 2027. Is that right?
them: That is right, thank you. Goodbye.
code: collect: done
engine: The courier is booked for Friday, January 15, 2027.  (after 0.7 s)
model: Thank you for using Swift Couriers. Goodbye and have a great day!
engine: (ends the conversation)
```
