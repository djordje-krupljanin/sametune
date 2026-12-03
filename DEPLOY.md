# Putting SameTune online

A step-by-step guide, from nothing to a live site with HTTPS, backups and email.
Plan for about an hour the first time. Most of it is waiting for things to be created.

**What it costs:** a small server (about €4–6/month) and a domain name (about €10/year).
The software, HTTPS certificates and a small email plan are free.

---

## 0. Before you start

- [ ] **Spotify Premium on your own account.** Since 2026, Spotify apps in development mode only work while
      the app owner has Premium. People sign up with a playlist check (no Spotify login), so the 5-user limit
      of development mode doesn't apply. See the README's "Spotify limits".
- [ ] **Put the code on GitHub** as a public repository:
      ```bash
      git init && git add . && git commit -m "SameTune"
      ```
      Then create an empty repository on github.com and follow its "push an existing repository" steps.
      The `.gitignore` keeps your `.env`, the database and backups out of it.
- [ ] **An SSH key** on your computer (to log in to the server safely). Check with `ls ~/.ssh/id_ed25519.pub`.
      If it doesn't exist, create one:
      ```bash
      ssh-keygen -t ed25519
      ```

## 1. Get a server

Any provider with **Ubuntu 24.04** works. Two good options:

| | Cost | |
|---|---|---|
| **Hetzner Cloud**, smallest shared server (2 CPU, 4 GB) | ~€4–6/month | Simple, reliable, EU-based. Recommended |
| **Oracle Cloud Free Tier** (Ampere/ARM server) | €0 | Free forever, but sign-up asks for a card and the setup screens are more complicated |

When creating the server:
- Image: **Ubuntu 24.04**
- Add your SSH key: paste the contents of `~/.ssh/id_ed25519.pub`
- Write down the server's **IP address**

Optional but worth it on Hetzner: turn on **Backups** for the server (about 20% extra). That gives you
copies outside the server, on top of the nightly database backups.

## 2. Get a domain and point it at the server

The domain is **sametune.app** (bought 3 December 2026). In the registrar's DNS settings add:

| Type | Name | Value |
|---|---|---|
| A | `@` (the domain itself) | your server's IPv4 address |
| AAAA | `@` | your server's IPv6 address (if it has one) |

`.app` domains only work over HTTPS (browsers enforce it). That's fine: the setup script gets a free HTTPS
certificate automatically. Just don't expect `http://sametune.app` to work before the server is running.

Wait until `ping sametune.app` shows your server's IP. This usually takes a few minutes, sometimes up to an hour.

## 3. Run the setup script

From your computer, log in to the server:

```bash
ssh root@YOUR_SERVER_IP
```

Then on the server (with your own domain and GitHub URL):

```bash
curl -fsSLO https://raw.githubusercontent.com/YOU/sametune/main/deploy/setup.sh
```

```bash
bash setup.sh sametune.app https://github.com/djordje-krupljanin/sametune.git
```

It takes a few minutes. It:
- updates Ubuntu and turns on automatic security updates
- turns on a firewall (only SSH, HTTP and HTTPS are open)
- installs Node.js (official, checksum-checked) and Caddy (web server with automatic HTTPS)
- creates a separate `sametune` user that runs the site with as few rights as possible
- downloads the code, creates the settings file with a random secret, and starts everything
- sets up the nightly backup (03:30) and the daily summary email (08:00, server time = UTC)

## 4. Fill in the settings

```bash
nano /etc/sametune/sametune.env
```

Fill in at least `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `OPERATOR_NAME`,
`OPERATOR_COUNTRY`, `SOURCE_URL` and `HOSTING_PROVIDER` (plus `EMAIL_PROVIDER` once you set up email).
The About, Privacy and Terms pages use them; until they're filled in, those pages show a red "not filled in yet". Save with Ctrl+O, Enter, Ctrl+X. Then:

```bash
sametune restart
```

## 5. Spotify dashboard

In your app on [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) → **Settings**:
Nothing else is needed: the playlist check and artist search only use the Client ID and secret.

Only if you turn on `SPOTIFY_LOGIN=1` ("Log in with Spotify"):
- **Redirect URIs:** add `https://sametune.app/callback` (you can keep the `127.0.0.1` one for local testing)
- **User Management:** add the Spotify accounts (name + the email of their Spotify account) that may use it, at most 5 in development mode

## 6. Email (required)

People sign up and log in with an email link, so the site needs to send email. Without SMTP settings the
links only go to the server log (fine for testing on your own computer, not for real users).

1. Create a free account at an email service, e.g. [Brevo](https://www.brevo.com) or [Resend](https://resend.com).
   Their free plans have daily limits, which is fine with one summary email per person per day.
2. **Verify your domain** there. They show 2–3 DNS records (SPF, DKIM, sometimes DMARC); add them at your
   registrar. This keeps the emails out of spam.
3. Copy their **SMTP** details into `/etc/sametune/sametune.env`:
   ```
   SMTP_HOST=...
   SMTP_PORT=587
   SMTP_USER=...
   SMTP_PASS=...
   MAIL_FROM="SameTune <noreply@sametune.app>"
   MAIL_REPLY_TO=support@sametune.app
   ```
   For **Resend**: `SMTP_HOST=smtp.resend.com`, `SMTP_USER=resend`, `SMTP_PASS=` an API key
   (Resend → API Keys, permission "Sending access").
4. Run `sametune restart`, then test with `sametune digest`.

## 7. Check that everything works

- [ ] `https://sametune.app` opens with a padlock
- [ ] `https://sametune.app/healthz` says `ok`
- [ ] **Sign up** with your email, open the link, connect Spotify with the playlist, pick artists, fill in both profiles
- [ ] `sametune status` shows the site running and both timers scheduled
- [ ] `sametune backup` writes a backup
- [ ] The "Test with fake users" button is **not** on the start page (`DEV_FAKE_LOGIN=0`)

## 8. Before you invite people

Go through **[LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md)** for the full list of risks and open points. The most important:

- [ ] Read the privacy page on the live site and adjust it if needed (in `src/views.js`). Is the contact email right?
- [ ] In the EU you may need a short "who runs this" notice (name + contact). Check your country's rules.
- [ ] Ask 2–3 friends to sign up and check that matching, "I'd like to connect" and blocking work for them.

---

## Day-to-day

Log in with `ssh root@YOUR_SERVER_IP`, then:

| Command | What it does |
|---|---|
| `sametune status` | Is the site running? When do backups and emails run next? |
| `sametune logs` | Live log (Ctrl+C to stop). Reports also show up here. |
| `sametune reports` | Open reports from users, grouped per account |
| `sametune ban <username> "reason"` | Delete an account and stop that Spotify username from coming back |
| `sametune reports --dismiss <username>` | Mark reports as handled without banning |
| `sametune backup` | Backup right now |
| `sametune update` | Install the newest version from GitHub (makes a backup first) |
| `sametune restart` | Restart after changing settings |

Check reports regularly, e.g. once a week, more often right after launch: either with `sametune reports` on the
server, or on the website at `/moderate`. That page is for the accounts listed in `MODERATOR_EMAILS` in the settings
file: they see only the open reports (username, how often, why, when) and can dismiss them or ban, nothing else.

### Updating the site

Change the code on your computer, test it locally (`npm test`, `npm run dev`), push to GitHub, then on the server:

```bash
sametune update
```

### Backups

- Every night a copy of the database goes to `/var/lib/sametune/backups/`; the last 14 days are kept.
- **Keep copies off the server too.** Turn on the provider's server backups (step 1), and/or copy them to
  your computer now and then:
  ```bash
  scp -r root@YOUR_SERVER_IP:/var/lib/sametune/backups ./sametune-backups
  ```

**Restoring a backup:**

```bash
systemctl stop sametune
ls /var/lib/sametune/backups/
cp /var/lib/sametune/backups/sametune-YYYY-MM-DDTHH-MM-SS.db /var/lib/sametune/sametune.db
rm -f /var/lib/sametune/sametune.db-wal /var/lib/sametune/sametune.db-shm
chown sametune:sametune /var/lib/sametune/sametune.db
systemctl start sametune
```

### If something is wrong

| Problem | Try |
|---|---|
| Site doesn't load | `sametune status`, then `sametune logs` |
| No padlock / HTTPS error | Does the domain point to the server (`ping sametune.app`)? Then `journalctl -u caddy -n 50` |
| "We couldn't open that playlist" | The playlist must be public: in Spotify, ⋯ → Make public (or Add to profile) |
| Every playlist check fails, or artist search finds nothing | `sametune logs`. Check `SPOTIFY_CLIENT_ID`/`SECRET`, and that your Spotify Premium is active |
| No login link arrives by email | Links only go to addresses confirmed on the profile. Check the SMTP settings (`sametune digest`) |
| With `SPOTIFY_LOGIN=1`: "INVALID_CLIENT: Invalid redirect URI" | The redirect URI in the dashboard must be exactly `https://sametune.app/callback` |
| With `SPOTIFY_LOGIN=1`: "SameTune is in a closed test" | In development mode they must be added under User Management (max 5) |
| No emails arrive | `sametune digest` and look for errors. Check the SMTP settings and the domain verification |
