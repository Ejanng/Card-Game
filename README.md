# 🃏 Card Night

Play **Tong-its**, **Pusoy Dos** and **Blackjack** online with friends. Create a table, share the link, and play from a phone or laptop. Play money only.

## Deploy to Vercel (about 5 minutes)

1. Go to [vercel.com/new](https://vercel.com/new), sign in with GitHub, and **import this repository**. Keep the default settings and click **Deploy**.
2. In the new project, open the **Storage** tab, then **Create Database** → **Upstash for Redis** (free plan). Connect it to the project. This adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables.
3. Open **Deployments**, click **⋯** on the latest deployment, then **Redeploy**, so the site picks up the database.
4. Open your site, enter your name, pick a game, and send the link to your friends.

The database is required on Vercel. Without it, the home page shows a red warning and rooms won't work.

## How it works

- Next.js app. Game rules run on the server (`lib/games/*`), and each player only receives their own cards.
- Room state lives in Upstash Redis and expires after 24 hours of inactivity.
- Browsers check for updates about once a second, and only while the tab is visible.
- The free Upstash plan comfortably covers a few game nights a month for a small group.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without Redis variables, rooms are kept in memory, which is fine for local testing. Open a second browser or a private window to join as another player.

```bash
npm test   # plays hundreds of simulated games to check the rules
```

## House rules

Each game has a **Rules** button. The rules are also written at the top of `lib/games/tongits.ts`, `pusoy.ts` and `blackjack.ts`. Chip amounts such as `BASE_BET`, `CHIPS_PER_CARD` and `MIN_BET` are constants at the top of those files.
