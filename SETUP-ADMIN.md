# The admin portal

Your private dashboard is at **https://palava-naija.vercel.app/admin/**. It shows:

- **How many people play:** playing now, players per day, new players, visits, hours played.
- **Where they play from:** a map of Nigeria by state, plus countries and cities.
- **What they play:** modes, game states, runners, how runs end, and runs by hour.
- **Devices and sources:** phone or computer, browser, and which link brought them (Instagram, WhatsApp, X…).
- **Live:** who is playing right now, and a list of recent visits.

## 1. Who can open it

In Vercel > the project > Settings > Environment Variables, add:

| Name | Value |
|---|---|
| `ADMIN_EMAILS` | the Google email(s) allowed in, separated by commas |

You also need `FIREBASE_SERVICE_ACCOUNT` and `FIREBASE_DATABASE_ID`. These are the same two the shop and State Wars use, so add them once.

Anyone else who opens /admin/ only sees the sign-in page. The server refuses their data even if they sign in with Google.

## 2. Firestore rules

Add the `stats_…` blocks from `firestore-rules-add.txt` to your rules and press Publish. They keep the stats server-only.

## 3. Deploy

Push to GitHub, or run `npx vercel --prod`. The `api` folder, the `admin` folder and `package.json` must all be included.

## 4. Optional: auto-delete old visit records

In Firebase > Firestore > TTL policies, add a policy on the field `expireAt` for the
collection groups `stats_sessions` (kept 45 days) and `stats_live` (kept 1 day).
The daily totals stay forever. Only the per-visit details are cleared.

## Cost

Each visit makes roughly 20–40 small database writes (one when the game opens, one per
finished run, one every two minutes of play). Firebase's free plan allows 20,000 writes a
day, which is enough for about 500–800 visits a day. Past that, switch Firebase to the
pay-as-you-go Blaze plan. Writes cost about $0.18 per 100,000, so roughly $1 a day at
10,000 visits.

## Privacy

- **Location:** country, state and city are worked out from the network connection by Vercel. There's no GPS, and IP addresses are never stored.
- **Identity:** each device gets a random id. Names and emails aren't collected, except that a signed-in player's account id is linked to their visits.
- **Opting out:** players can switch this off in Settings > "Share anonymous play stats".

Mention this in your privacy policy. Nigeria's Data Protection Act expects you to tell players what you collect.
