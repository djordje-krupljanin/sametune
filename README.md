# Soundmate

Find your music twin: someone who listens exactly like you.

People log in with Spotify, fill in a few details (closest big city, country, age, star sign,
usual listening time, on Spotify since, favourite artist) and get notified when someone scores
as a likely twin. The more people join, the better everyone's chances.

Open source (MIT), non-commercial, no ads, no tracking.
Uses the Spotify Web API. Not affiliated with or endorsed by Spotify.

## How it works

1. **Log in with Spotify.** Proves the profile really belongs to you (nobody can sign up as
   someone else), so there's no separate password. Reads your username and top 50 artists.
2. **"Is this you?"** shows the Spotify profile that was found so you can confirm it.
3. **Two profiles**, both filled in by everyone:
   - **About you**: where you live now (closest big city, country), the country of your Spotify
     account (read from Spotify when it provides it, otherwise chosen in the form), age, star sign,
     listening time, on Spotify since, favourite artist.
   - **Your twin**: the person you'd love to find: Spotify account country, age range, star sign
     (or any), listening time, on Spotify since (or any), an artist they love.
4. **Both searches always run** for every pair:
   - **Someone like me** compares your profile with theirs, using where you both **live now**.
   - **Someone I describe** compares your twin description with their profile, using the country
     of their **Spotify account** (Spotify only stores a country, not a city).
5. **Matching** runs every time someone saves their profile or logs in. Only people who share
   at least one artist (or love the twin artist you asked for) are compared, which keeps it fast
   with lots of users.
6. **Matches page** (your start page once logged in) shows the **highest score** per person,
   closest twin first, with a filter: **Both / Someone like me / Someone I describe**. If someone
   else's twin description fits you, you see them too ("They're looking for someone like you").
7. **Notification** in the app (badge on "Matches") and optionally by email.
8. **You decide what to share**: usernames are never shown automatically. Once both people say
   "I'd like to connect", each can choose to share their Spotify username (and stop sharing again),
   nothing else. There is no chat or messaging on purpose: any contact happens outside Soundmate, only if both want it.

### Match score (0–100)

| Criterion | Points |
|---|---|
| Shared artists (required: no shared artist means no match) | up to 40 (4 per shared artist, max 20, +20 same favourite / +10 favourite in other's top list) |
| Location. Like me: same city / same country you live in. Described: Spotify account country | 25 / 10 · 25 |
| Age gap 0 / ≤2 / ≤5 years | 10 / 7 / 4 |
| Same usual listening time | 10 |
| On Spotify since: same year / 1 year apart | 10 / 5 |
| Same star sign | 5 |

For **"Someone I describe"** the same weights are used, but compared with the described twin.
Star sign and "since" can be "any"; those don't count, so the score is the points earned out of the
points possible (an age inside your range gets full points, within 2 years of it gets some).

A pair is shown once any of its scores reaches `MATCH_THRESHOLD` (default 60). Tweak the
weights in [src/score.js](src/score.js).

## Run it locally

You need [Node.js](https://nodejs.org) 22.13 or newer (it includes the built-in SQLite database used here).

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://127.0.0.1:3000.

### Try it without Spotify (fake users)

Set `DEV_FAKE_LOGIN=1` in `.env`, then:

```bash
npm run seed      # creates 40 fake users with profiles and matches
npm run dev
```

Click **Test with fake users** on the start page. You can log in as any fake user or create a
new one and go through the whole flow. This never works with `NODE_ENV=production`.

### Connect real Spotify login

1. Go to https://developer.spotify.com/dashboard, log in, and **Create app**.
2. Redirect URI: `http://127.0.0.1:3000/callback` (Spotify doesn't accept `localhost`, use `127.0.0.1`).
   Select **Web API**.
3. Copy the **Client ID** and **Client secret** into `.env` (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`).
4. Restart and click **Log in with Spotify**.

**Important limit:** new Spotify apps run in *development mode*, where only a small number of
Spotify accounts that you add by hand under **User Management** in the dashboard can log in.
To open it to everyone you have to apply for *extended quota* in the dashboard. Check Spotify's
current requirements there; they've become strict.

## Tests

```bash
npm test
```

## Put it online

**Follow [DEPLOY.md](DEPLOY.md)** for the step-by-step guide. The `deploy/` folder has a setup script for a
fresh Ubuntu server: HTTPS, firewall, background service, nightly backups, daily summary emails,
and a `musictwin` command for reports, bans and updates.

### Overview

The app is a single Node.js process plus one SQLite file, so it runs on almost anything.
For real (non-`127.0.0.1`) addresses Spotify requires **https** redirect URIs.

- **Free:** an "always free" VM from a cloud provider (e.g. Oracle Cloud Free Tier), with
  [Caddy](https://caddyserver.com) in front for free automatic HTTPS, and a free subdomain
  (e.g. DuckDNS) or your own domain.
- **Cheap and simple:** a small VPS (about €4–5/month) plus a domain (about €10/year).
- Avoid hosts whose free tier wipes the disk on restart: the SQLite database would be lost.

Production settings:

```
NODE_ENV=production
BASE_URL=https://your-domain.example
SESSION_SECRET=<long random string>
DEV_FAKE_LOGIN=0
```

…and add `https://your-domain.example/callback` as a redirect URI in the Spotify dashboard.

Email notifications are optional. Any SMTP account works (e.g. a free Brevo account or a Gmail
app password); without one, emails are only printed to the server log.

## Scaling notes

- Matching only looks at users who share at least one artist (indexed), capped at
  `CANDIDATE_LIMIT` (default 2000) most-overlapping users per run.
- SQLite in WAL mode comfortably handles tens of thousands of users on one server. At the
  hundreds-of-thousands level, move to PostgreSQL and run matching in a background job queue.
- Very popular artists (millions of fans) make the candidate query heavier. At that point,
  ignore the most common artists when finding candidates, or precompute similarity in batches.

## Project layout

```
src/server.js     routes and pages
src/spotify.js    Spotify login, profile, top artists, artist search
src/score.js      the match score (pure function, tested)
src/matching.js   finding and storing matches
src/notify.js     emails: daily summary + "it's mutual"
src/safety.js     block, report, ban
src/ratelimit.js  per-IP rate limits
src/users.js      user data access
src/views.js      HTML templates
src/db.js         SQLite schema
src/dev.js        fake users for local testing
scripts/          seed, send-digest, backup, reports, ban
deploy/           server setup, update script, Caddy (HTTPS), systemd services and timers
public/           CSS and the small page script
```

## Privacy

See the in-app Privacy page. In short: only the data needed for matching is stored, Spotify
tokens aren't kept after login, email addresses are never shown, usernames are only shown
if that person chooses to share them after a mutual yes, and users can delete everything instantly from "My profile".

## License

MIT, see [LICENSE](LICENSE).
