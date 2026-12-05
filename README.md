# SameTune

Find your musical soulmate: someone who listens to the same tunes as you.

People pick two screenshots of their Spotify Wrapped, check the profile they fill in, and see their
possible matches right away, without an account. To keep the profile and get notified when someone scores
as a likely musical soulmate, they save it with their email.
Before connecting with someone, they show that their Spotify account is theirs (with a playlist, no
Spotify login needed). The more people join, the better everyone's chances.

Open source (MIT), non-commercial, no ads, no tracking.
Uses the Spotify Web API. Not affiliated with or endorsed by Spotify.

## How it works

1. **Fill in your profile, helped by Spotify Wrapped** (`/start`, no account needed). People pick screenshots of their Wrapped
   summary (top 5 artists, top genre) and their Audio Twin (city, age, star sign, listening time,
   on Spotify since). They are read **in the browser** with tesseract.js (served from our own
   `node_modules`, see `/vendor/...` in `src/server.js`), never uploaded. Found artists are matched
   through the normal artist search (allowing for misread letters), and the person checks everything
   before saving. Both cards have a fixed layout, so `public/wrapped.js` finds the card on the picture,
   cuts out each answer (artist rows, genre, city, age...), removes the grain and reads each piece as
   one line. That works in any language written in the Latin alphabet; if it finds too little, the whole
   picture is read as a fallback.
2. **See your matches right away.** The form is scored against everyone with the normal matching, but
   nothing is stored and nobody is told. The checked profile travels with the page as a draft signed with
   `SESSION_SECRET` (so artist names can't be slipped in), valid for 6 hours.
3. **Save with your email.** SameTune emails a link and a 6-digit code; the draft waits with that email
   (`email_links.draft`, 30 minutes) and is saved when the link or code is used, which also confirms the
   address and creates the account. An existing profile is never overwritten this way. Logging in later
   works the same way (enter your email, open the link or type the code). No passwords.
4. **Verify your Spotify account before connecting.** Matches show up right away, but saying "I'd
   like to connect" needs a verified Spotify account. Verified people get a ✓ and are listed first;
   people who don't verify within 14 days stop being shown to others. The page first explains why: usernames can be shared
   after a mutual yes, so nobody may pretend to be someone else. SameTune shows a name like
   `SameTune K7Q2XP`; you create a playlist with that name in Spotify (it can stay empty) and paste
   its link. Only the owner of an account can create playlists in it, so the playlist's owner is
   your verified Spotify username. Each Spotify account can be connected to one SameTune account.
   This works for any number of users; see "Spotify limits" below for why there's no Spotify login.
   (Reading the songs of a Wrapped playlist directly isn't possible: Spotify only allows that for
   playlists of users who logged in with Spotify.)
5. **Pick your artists**: the artists you listen to most (at least 3, up to 50), via search.
6. **Two profiles**:
   - **About you**. Needed (marked * on the form): the closest big city to where you live (picked
     from a list of 12,000+ cities; the country comes with it), birth year, star sign, 1 to 5 top genres
     from your Spotify Wrapped (searched among Spotify's ~6,300 genre names) and at least 3 artists.
     Optional: listening time, on Spotify since, favourite artist. Empty optional fields earn no points.
   - **Your soulmate** (optional as a whole): the person you'd love to find. Once someone starts it,
     city, age and star sign are needed; listening time, on Spotify since and an
     artist both of you listen to stay optional ("any"). Leaving it all empty turns the
     "someone I describe" search off. Each * explains itself on hover or tap.
7. **Both searches run** for every pair:
   - **Someone like me** compares your profile with theirs.
   - **Someone I describe** compares your soulmate description with their profile.
8. **Matching** runs every time someone saves their profile or logs in. Only people who share
   at least one artist (or love the artist you asked for) are compared, which keeps it fast
   with lots of users.
9. **Matches page** (your start page once logged in) shows the **highest score** per person,
   closest match first, with a filter: **Both / Someone like me / Someone I describe**. If someone
   else's soulmate description fits you, you see them too ("They're looking for someone like you").
10. **Notification** in the app (badge on "Matches") and optionally by email.
11. **You decide what to share**: usernames are never shown automatically. Once both people say
   "I'd like to connect", each can choose to share their Spotify username (and stop sharing again),
   nothing else. There is no chat or messaging on purpose: any contact happens outside SameTune, only if both want it.

### Match score (0–100)

**"Someone like me"** is all about music taste:

| Criterion | Points |
|---|---|
| Shared artists (required: no shared artist means no match) | 8 each, max 40 |
| Favourite artist: the same / in the other's list | +15 / +8 |
| Artists you don't share, but in the same main genre (where Spotify gives the artist's genres) | +3 each, max 12 |
| Shared top genres | +4 each, max 12 |
| Similar top genres: not the same, but the same main genre (indie pop ~ synth pop) | +1 each, max 3 |
| *Music is capped at* | *80* |
| Location: same city / same country | 10 / 5 |
| Age gap ≤3 / ≤7 / ≤12 years | 10 / 7 / 4 |

When you listen, since when you use Spotify and star sign don't count here. Main genres come from the
words in Spotify's genre names (`mainGenres()` in `src/score.js`): "indie pop" is pop and indie,
"deep house" is electronic. Artist genres are stored when Spotify sends them (search and artist
lookups, table `artist_genres`); Spotify doesn't always include them, and then that part just doesn't count.

**"Someone I describe"** keeps its own weights, compared with the described soulmate: artists 40,
location 25, age 10, listening time 10, on Spotify since 10, star sign 5.
Empty fields don't count, so the score is the points earned out of the points possible (an age inside
your range gets full points, within 2 years of it gets some).

**Age safety rule** (both searches): the younger person decides the allowed gap. Under-18s are only
matched with under-18s, at most 2 years apart; for adults it's 4 years (18–19), 8 (20–24), 12 (25–29),
18 (30–39) and 25 (40+).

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

### Connect Spotify

1. Go to https://developer.spotify.com/dashboard, log in, and **Create app**. Select **Web API**.
   (Spotify asks for a redirect URI; use `http://127.0.0.1:3000/callback`. It's only used by the
   optional "Log in with Spotify", see below.)
2. Copy the **Client ID** and **Client secret** into `.env` (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`).
3. Restart, click **Get started**, fill in the form, save it with your email and open the link (without
   SMTP settings, emails are printed in the terminal). Then verify: create a playlist with the name shown
   and paste its link.

The playlist check and artist search only use the app's own credentials, so they work for any number of
people. Your Spotify account (the app owner) needs **Spotify Premium** while the app is in development mode.

### Spotify limits, and why there's no "Log in with Spotify" by default

Since February 2026, Spotify apps in *development mode* (every new app) allow "Log in with Spotify" for at
most **5 accounts**, added by hand under **User Management** in the dashboard. Lifting that needs
*extended quota*, which Spotify in practice only gives to established businesses
([migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)).
That's why people prove their username with a playlist instead.

The Spotify login is still in the code. Turn it on with `SPOTIFY_LOGIN=1` if Spotify ever approves extended
quota (or to try it with your allowlisted accounts). It then also reads people's real top artists.
People who aren't on the User Management list get a "SameTune is in a closed test" page.

## Tests

```bash
npm test
```

## Put it online

**Follow [DEPLOY.md](DEPLOY.md)** for the step-by-step guide. The `deploy/` folder has a setup script for a
fresh Ubuntu server: HTTPS, firewall, background service, nightly backups, daily summary emails,
a `sametune` command for reports, bans and updates, and a Litestream config for off-server backups to Cloudflare R2.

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
BASE_URL=https://sametune.app
SESSION_SECRET=<long random string>
DEV_FAKE_LOGIN=0
```

…and add `https://sametune.app/callback` as a redirect URI in the Spotify dashboard.

Email is needed online: people sign up and log in with an emailed link or 6-digit code. Any SMTP account works (e.g. a free Brevo account or a Gmail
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
src/spotify.js    Spotify: playlist check, artist search, optional Spotify login
src/loginlink.js  sign up and log in with an emailed link or 6-digit code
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
public/           CSS, the small page script, wrapped.js (reads Wrapped screenshots) and fonts
```

## Privacy

See the in-app Privacy page. In short: only the data needed for matching is stored, Spotify
tokens aren't kept after login, email addresses are never shown, usernames are only shown
if that person chooses to share them after a mutual yes, and users can delete everything instantly from "My profile".

## License

MIT, see [LICENSE](LICENSE).
