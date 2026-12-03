# SameTune: things to think about before going public

A list of problems and hurdles to go through before inviting strangers.
Tick things off as you go.

**Priority:**
🔴 sort out before going public · 🟡 sort out soon after, or before you grow · 🟢 nice to have / later

---

## 1. Spotify (the biggest hurdle)

Since February 2026 Spotify's *development mode* (where every new app starts) is much stricter. See the
[migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
and [changelog](https://developer.spotify.com/documentation/web-api/references/changes/february-2026).
Checked on 2 December 2026:

| Rule | What it means for SameTune |
|---|---|
| "Log in with Spotify" for max **5 users**, added by hand under **User Management** | Not used by default. People sign up with the playlist check instead, which has no user limit |
| `GET /users/{id}` and `GET /users/{id}/playlists` removed | That's why people paste the playlist link instead of just typing their username |
| `GET /playlists/{id}` still available | The playlist check uses it, with the app's own credentials |
| The app owner needs **Spotify Premium** | If your Premium lapses, the playlist check and artist search stop working for everyone |
| `GET /me` no longer returns `email` or `country` | Handled: people type their email (and confirm it) and pick their Spotify country in the form |
| Search returns at most 10 results | Fine: artist search asks for 8 |
| Extended quota (no user limit) is in practice only for businesses (reportedly ~250k monthly users) | A hobby project will very likely be rejected |

- [x] 🔴 **The 5-user limit.** ✅ Done: people sign up with an email link, then verify their Spotify username once with a playlist named with a code
      (`/spotify`), log in with an email link, and pick their artists themselves.
      "Log in with Spotify" is still in the code, off unless `SPOTIFY_LOGIN=1`.
- [ ] 🔴 **Test the playlist check for real** with a few friends, on phone and computer: creating the playlist,
      Share → Copy link, pasting it. Check that a brand-new playlist is public by default, and that
      Spotify still sends the playlist's owner (`GET /playlists/{id}`).
- [ ] 🟡 **Taste is self-reported now.** Nobody can prove which artists they really listen to. Someone who lies
      mainly gets worse matches, so this is low risk. If it becomes a problem: let people add their real
      top artists from the Spotify data export (spotify.com → Account → Privacy), or from Last.fm.
- [ ] 🟡 **Someone could verify a throwaway Spotify account.** Same as "fake profiles" under Safety: a
      verified username proves the account is theirs, not who the person is.
      → Don't spread users over several Client IDs to get around Spotify limits: they share one quota and it's
        likely against Spotify's terms.
- [ ] 🔴 **Spotify Premium on the owner account.** Keep it paid: without it the playlist check and artist search stop.
- [ ] 🔴 **Spotify's Developer Terms and Policy.** Read them with this exact use case in mind:
      showing one user's listening data to *other* users, matching people, and storing data.
      → Look specifically at rules on sharing user data, how long you may keep it, and which kinds of apps are allowed.
- [ ] 🔴 **Branding rules.** You may not use the Spotify logo or name in a way that looks official.
      The "Log in with Spotify" button (only shown with `SPOTIFY_LOGIN=1`) has its own design rules.
      → Keep "Not affiliated with Spotify" in the footer and check the button against Spotify's design guidelines.
- [ ] 🟡 **Spotify can change or remove API features.** They did so in late 2024 and again in February 2026.
      If reading a playlist (`GET /playlists/{id}`) or search disappears, sign-up or the artist picker breaks.
      → Follow the Spotify developer changelog. Fewer features used = less risk.
- [x] 🟡 **Account country isn't provided** (removed in February 2026). ✅ Handled: users pick it themselves,
      so they can enter anything.
- [x] 🟢 **Accounts not on the User Management list** ✅ get a clear "closed test" page instead of a generic error.
- [ ] 🟡 **Top artists get out of date.** They're only refreshed when someone logs in again.
      Inactive users keep old taste data.
      → See "stale profiles" under Product.
- [ ] 🟢 **Users can revoke access** at spotify.com → Account → Apps. SameTune doesn't notice that.
      Their profile stays until they delete it.
- [ ] 🟢 **Spotify rate limits.** All your development-mode apps share one quota. A big rush of logins can get
      temporarily blocked by Spotify (429 errors).

## 2. Safety (people meeting strangers)

- [x] 🔴 **Minors and adults.** ✅ Done: under-18s only match under-18s (max 2 years apart), and the allowed
      age gap grows with the younger person's age (19: 3 years, 20–24: 5, 25–29: 8, 30–39: 12, 40+: 20).
      Adjust the numbers in `AGE_GAP_RULES` in `src/score.js` if you want.
- [x] 🔴 **Sharing is now a choice** ✅: after a mutual yes, each person decides whether to share their
      username (with a warning to check Spotify privacy settings), and can stop sharing again.
- [ ] 🟡 **What a shared username exposes.** After a mutual "yes", the other person can open your Spotify
      profile. Depending on settings, that shows a real name, photo and public playlists, and Spotify now has
      in-app messages.
      → Say this clearly before people click "I'd like to connect". Suggest checking Spotify privacy settings.
- [ ] 🔴 **People can be identified.** City + exact age + taste + username can be enough to find
      someone in real life.
      → Consider showing an age range ("25–29") instead of the exact age, and only the country for small cities.
- [x] 🔴 **Email addresses aren't verified.** ✅ Done: nobody gets emails until they click a confirmation link
      (valid 48 hours, "send again" button on the profile). A changed address must be confirmed again.
- [ ] 🔴 **Who handles reports, and how fast?** There's a `sametune reports` command and a `/moderate` page for the accounts in `MODERATOR_EMAILS` (they only see open reports), but no alerts.
      → Decide how often you check (daily right after launch), and write on the privacy page where people
        can turn for urgent problems.
- [ ] 🟡 **Fake profiles.** Spotify accounts are free and quick to create, so a banned person can come back
      with a new account. Bans only block that one username.
- [ ] 🟡 **People lie about age.** There's no age check apart from the checkbox. Be clear about this in the terms.
- [ ] 🟡 **Is it friendship or dating?** People will read it either way. Decide and say it on the start page.
      It changes expectations, the safety tips, and possibly legal requirements.
- [ ] 🟢 **Safety tips page:** meet in public, don't share your address, how to block or report.

## 3. Privacy and legal (GDPR if you have EU users)

- [x] 🔴 **Privacy policy that's actually complete.** ✅ Written (`/privacy`, text in `src/legal.js`): who runs it,
      what's stored, legal bases, who sees what, providers, retention, rights, cookies, age.
- [ ] 🔴 **Fill in who runs it** in the settings file: `OPERATOR_NAME`, `OPERATOR_COUNTRY`,
      `SOURCE_URL`, `HOSTING_PROVIDER`, `EMAIL_PROVIDER` (and `OPERATOR_ADDRESS` if your country requires one).
      Until then the pages show a red "not filled in yet". (`CONTACT_EMAIL` is already support@sametune.app.)
- [ ] 🟡 **Have the legal texts read once by someone who knows the rules** (a law student friend, a
      volunteer legal clinic…). They're a solid standard for a hobby project, but they're not legal advice.
- [x] 🔴 **Contact details / imprint.** ✅ `/about` page shows name, optional address and email from the settings.
      Check whether your country requires a postal address (Germany and Austria do).
- [x] 🔴 **Terms of use.** ✅ Written (`/terms`): free, non-profit, minimum age, rules of conduct, safety tips,
      moderation, no guarantees, limited liability. People agree to them at sign-up.
- [ ] 🟡 **Data processing agreements** with the server host and the email provider. Most offer a
      standard one you accept in their dashboard.
- [ ] 🟡 **Data export requests.** People may ask for a copy of their data. Right now that's a manual job.
      → Add a "download my data" button, or at least a script for it.
- [ ] 🟡 **What if data leaks?** Under GDPR you have to report a data breach within 72 hours.
      → Know beforehand who you'd contact and how you'd tell users.
- [ ] 🟡 **Inactive accounts.** GDPR says don't keep data longer than needed.
      → E.g. delete profiles after 12 months without a login (with an email warning first).
- [ ] 🟢 **Cookies:** only one login cookie is used, which normally doesn't need a cookie banner.
      Keep it that way (no analytics or tracking scripts).
- [ ] 🟡 **The name "SameTune".** Renamed from "Soundmate" on 3 December 2026, because that name was taken
      (Soundmate Ltd. audio apps, a "Soundmate-Live" social app, a "SOUND-MATE" US trademark).
      A quick web search found nothing called "SameTune" (app, music service or trademark).
      ✅ Domain **sametune.app** bought on 3 December 2026; GitHub repository renamed to `sametune`.
      → Before you print anything: check the app stores, the EU trademark database (euipo.europa.eu,
        "eSearch plus") and your own country's register.
## 4. Product (will people actually find a match?)

- [ ] 🔴 **Empty start ("cold start").** With few users, almost nobody gets a match, and people who see
      "No soulmates here yet" don't come back.
      → Launch in one city, school, university or community first, so people are close together.
      → Say clearly that it gets better as more people join, and that they'll get an email when someone is found.
- [ ] 🟡 **Very popular artists make everyone look alike.** Sharing Taylor Swift says less than sharing
      a small local band.
      → Give rare shared artists more points than very popular ones.
- [ ] 🟡 **Match threshold (60%).** It may be too strict (no matches) or too loose (bad matches).
      → Watch real data after launch and adjust `MATCH_THRESHOLD`.
- [ ] 🟡 **Stale profiles.** People who signed up once and left still show up as matches and never answer.
      → Hide people who haven't logged in for a few months, or show "last active".
- [ ] 🟡 **"Waiting for them" forever.** If the other person never answers, the match stays open.
      → E.g. a reminder in the summary email, or let matches expire after some weeks.
- [ ] 🟢 **Only English.** Translate if your audience is mostly e.g. Danish- or German-speaking.
- [ ] 🟢 **Accessibility:** test with keyboard only and a screen reader, and check text contrast.
- [ ] 🟢 **New Spotify accounts** have few or no top artists yet, so they get few matches.

## 5. Technical

- [ ] 🔴 **Not tested for real yet:** Spotify login with a real account, sending real emails.
      Test both with a few friends before going public. (`setup.sh` ran fine on a real server on 3 December 2026.)
- [ ] 🔴 **`DEV_FAKE_LOGIN` must be `0` online.** Otherwise anyone can log in as anyone. The app refuses
      it in production mode, but double-check the settings file.
- [ ] 🔴 **Backups off the server.** The nightly backups live on the same server. If the server is lost,
      they're gone too.
      → Set up Litestream to Cloudflare R2 (DEPLOY.md, step 8).
      → Try restoring a backup once, so you know it works (the restore test in step 8).
- [ ] 🟡 **Monitoring.** Nobody notices if the site goes down.
      → Free uptime monitor (e.g. UptimeRobot, Better Stack) on `https://sametune.app/healthz`, alerting you by email.
- [ ] 🟡 **Security updates for the app's packages.** Ubuntu updates itself, but the app's npm packages don't.
      → Run `npm audit` and update now and then (e.g. monthly), then `sametune update`.
- [ ] 🟡 **Email limits.** Free email plans have daily limits (often a few hundred a day). With more users,
      the summary emails go over that.
      → Watch the provider's dashboard and budget for a paid plan if it grows.
- [ ] 🟡 **Restarting loses queued matching.** If the server restarts right after someone saves their
      profile, their matching may be skipped until they save or log in again.
      → Run a catch-up matching job at startup or nightly.
- [ ] 🟢 **Growth limits.** One server with SQLite handles tens of thousands of users. Beyond that you'd move
      to PostgreSQL, a real job queue and more servers. Not needed for launch.
- [ ] 🟢 **Extra protection against forged form posts (CSRF).** Today this relies on the browser's
      SameSite cookie protection, which is fine for modern browsers. Real CSRF tokens are stronger.

## 6. Your time and money

- [ ] 🟡 **Ongoing work:** checking reports, answering emails and privacy requests, updates, fixing problems.
      Even small, estimate 1–2 hours a week, more right after launch.
- [ ] 🟡 **Costs:** server (~€4–6/month), domain (~€10/year), maybe email if it grows. Decide how you pay
      for it long-term (out of pocket, donations…). "Non-commercial" can still accept donations, but check
      local rules if you do.
- [ ] 🟡 **What if you want to stop?** Have a shutdown plan: tell users, delete all data and backups,
      revoke the Spotify app.
- [ ] 🟢 **Help from others:** since it's open source, decide whether you accept contributions on GitHub
      and how (a short CONTRIBUTING note).

## 7. Getting people to join

- [ ] 🟡 **How will people find it?** It only works with many users in the same places.
      Plan where you announce it: friends, communities, a subreddit, local music groups, social media.
- [ ] 🟢 **Easy sharing:** a "share SameTune" link or image after sign-up ("I just joined to find my musical soulmate").

---

## Already in place ✅

These are handled in the current code, so no work is needed. Good to know when you go through the list:

- Sign-up and login by email link (address confirmed before the account exists), no passwords stored
- Spotify username verified with a playlist, one SameTune account per Spotify account (nobody can claim someone else's username)
- Spotify login tokens aren't kept
- Spotify usernames only shown after both say yes
- Block and report on every match, bans, blocks survive account deletion
- Account deletion that removes everything right away
- Age, terms and privacy checkbox at sign-up
- Age-gap safety rule (minors only with minors), email confirmation before any email
- Privacy policy, terms of use and About page
- Rate limits, security headers, HTTPS via Caddy, firewall, automatic Ubuntu security updates
- Nightly backups (14 days), daily summary email instead of one per match
- No tracking, no ads, a single login cookie
