# {name}

This is an agent made with [Decorum](https://decorumhq.com). It takes reservations for an inn, and you can turn it into whatever
you need.

You need Node 24 or later and an API key for a model. Copy `.env.example` to `.env` and fill in one of the keys.

| Command | |
|---|---|
| `npm run dev` | Talk to the agent in the browser and see what the engine is doing |
| `npm run chat` | Talk to it in the terminal |
| `npm run check` | Check the types, and list all problems in the agent |
| `npm test` | Test its rules without a model |
| `npm run evals` | Run conversations with a real model, where another model plays your customers |
| `npm start` | Start the server that [Decorum Cloud](https://decorumhq.com) calls |
| `npm run deploy` | Test the agent in the cloud and make it live |

- `agent.ts` is the agent. Node runs it directly, so there's no build step.
- `diary.ts` is a placeholder for your own system.
- `agent.test.ts` has the tests and `evals.ts` has the evals.
- `server.ts` lets the cloud call the agent's functions.
- `decorum.json` has the settings for the cloud. Your editor can complete them.

## Deploy to Decorum Cloud

The conversations run in the cloud, whether they're on the phone or on your website. Your code runs on your server, and the cloud
calls it over signed HTTP.

1. Create a project at [app.decorumhq.com](https://app.decorumhq.com). Put its API key into `.env` as `DECORUM_API_KEY`, and its signing
   secret as `DECORUM_SIGNING_SECRET`.
2. Run `npm start` on a server that can be reached from the internet, with the same signing secret. It listens on port 8080, or on
   the one you set in `PORT`.
3. Add the URL of that server to `decorum.json`: `"tools": { "url": "https://inn.example.com" }`.
4. Run `npm run deploy`.
