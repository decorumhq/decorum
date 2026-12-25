# Recorded with gemini-3.6-flash

Unedited output of `npm run evals -- handbook --record`. Another model played the user.

Time to the first words: 0.9 s (p50), 1.0 s (p95), over 20 replies.

## finds the answer in the handbook

Passed 3 of 3 times.

```text
engine: Hi, this is Robin from the IT help desk, I'm an AI. What's the trouble?
them: Hi Robin. I'm working from home today and I can't seem to open the wiki, but my email is working fine.
model: I can look that up in the IT handbook for you.  (after 1.0 s)
code: article: VPN: install the app “Gate” from the self-service portal. It is needed for the wiki and the file server, and not for email.
model: You need to install the Gate app from the self-service portal. It is required to access the wiki from home, though you do not need it for email.
them: Where do I get that portal from?
model: You can reach the self-service portal online at portal.example.com, even when working from home.  (after 0.7 s)
them: Okay, I went there, installed the Gate app, and now the wiki opens. Thanks for your help! Goodbye.
model: Glad to hear that fixed it for you! Have a great day.  (after 1.0 s)
engine: (ends the conversation)
```

## makes nothing up, and opens a ticket

Passed 3 of 3 times.

```text
engine: Hi, this is Robin from the IT help desk, I'm an AI. What's the trouble?
them: Hi Robin. The projector in the meeting room is staying dark and shows error 17. Can someone come take a look at it?
model: I can open a ticket for our IT team to inspect the projector. May I have your work email address to get that started?  (after 0.7 s)
them: It's kim@example.com.
model: Got it, kim@example.com.  (after 0.9 s)
engine: I'll open a ticket about this: the projector in the meeting room stays dark and shows error 17. They will write to kim@example.com. Is that right?
them: Yes, that's right. Thanks!
code: ticket: T-101
engine: Your ticket is T-101. Somebody will write to you today.  (after 0.8 s)
model: You are very welcome! Have a great rest of your day, goodbye!
engine: (ends the conversation)
```
