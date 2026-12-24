# Security

## Reporting a vulnerability

Please report vulnerabilities in private, and don't open a public issue. On GitHub, open the
[Security tab](https://github.com/decorumhq/decorum/security) of this repository and choose **Report a vulnerability**. If you can't
use GitHub, write to security@decorumhq.com.

Tell us what an attacker can do and how to reproduce it. Often a log of the conversation (`talk.log`) is all we need. Please
remove personal data first.

We'll reply within three working days and tell you what we found and when a fix will be released. We'll also name you in the
release notes, unless you'd rather not be named. Please give us a reasonable amount of time to release the fix before you
publish anything.

## What counts as a vulnerability

[`docs/guarantees.md`](docs/guarantees.md) lists what can't happen in Decorum, no matter what a model or a user says. If you find
a conversation where one of these things does happen, that's a vulnerability. For example:

- Your code runs although one of its needs isn't met, or with different values than the user agreed to.
- A secret value or locked reference text reaches the model.
- An act that needs a yes starts without one, or starts twice after a single yes.
- `serve` accepts a request that isn't signed, was changed, or was sent before.

It's also a vulnerability if someone can read a chat that isn't theirs or take part in it.

The following aren't vulnerabilities in Decorum, but you can still open an issue about them:

- The model says something wrong, rude or off topic in its own words.
- The model misreads a reply as a yes. If that's too risky for an act, use `button: true`.
- Your own functions do more than the user is allowed to do. Check authorization there, too.

## Supported versions

Until 1.0, only the latest version gets fixes.
