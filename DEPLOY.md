# Putting SameTune online

A step-by-step guide, from nothing to a live site with HTTPS, backups and email.
Plan for about an hour the first time. Most of it is waiting for things to be created.

**What it costs:** a small server (about €6/month) and a domain name (about €10/year).
The software, HTTPS certificates, a small email plan and off-server backups (Cloudflare R2 free tier) are free.

---

## 0. Before you start

- [ ] **Spotify Premium on your own account.** Since 2026, Spotify apps in development mode only work while
      the app owner has Premium. People verify their Spotify account with a playlist check (no Spotify login), so the 5-user limit
      of development mode doesn't apply. See the README's "Spotify limits".
- [ ] **Put the code on GitHub** as a public repository:
      ```bash
      git init && git add . && git commit -m "SameTune"
      ```
      Then create an empty repository on github.com and follow its "push an existing repository" steps.
      The `.gitignore` keeps your `.env`, the database and backups out of it.
- [ ] **How you'll log in to the server.** Either the root password Hetzner emails you (simplest; use a long,
      random one), or an SSH key (safer). Nothing in the setup turns off password login. For a key, check with
      `ls ~/.ssh/id_ed25519.pub` (Windows PowerShell: `Test-Path $env:USERPROFILE\.ssh\id_ed25519.pub`).
      If it doesn't exist, create one:
      ```bash
      ssh-keygen -t ed25519
      ```

## 1. Get a server

Any provider with **Ubuntu 24.04** works. Two good options:

| | Cost | |
|---|---|---|
| **Hetzner Cloud**, smallest shared server (2 CPU, 4 GB) | ~€6/month (CX23; prices rose in June 2026) | Simple, reliable, EU-based. Recommended |
| **Oracle Cloud Free Tier** (Ampere/ARM server) | €0 | Free forever, but sign-up asks for a card and the setup screens are more complicated |

When creating the server:
- Image: **Ubuntu 24.04**
- Optional: add your SSH key (paste the contents of `~/.ssh/id_ed25519.pub`). Without one, Hetzner emails you a
  root password.
- If you add a Hetzner firewall, allow TCP **22**, **80** and **443**. The setup script also turns on the server's
  own firewall with the same ports.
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

If the domain's DNS is at **Cloudflare**, set the records' **Proxy status** to **DNS only** (grey cloud), so Caddy
can get its HTTPS certificate directly. If you turn the proxy on later, set Cloudflare's SSL mode to **Full (strict)**.

Wait until `ping sametune.app` shows your server's IP. This usually takes a few minutes, sometimes up to an hour.

## 3. Run the setup script

From your computer, log in to the server:

```bash
ssh root@YOUR_SERVER_IP
```

Then on the server:

```bash
curl -fsSLO https://raw.githubusercontent.com/djordje-krupljanin/sametune/main/deploy/setup.sh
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

People sign up and log in with an emailed link or code, so the site needs to send email. Without SMTP settings the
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
5. **Receiving mail** (e.g. `support@sametune.app`, shown as the contact address): if the domain's DNS is at
   Cloudflare, its free **Email Routing** can forward it to your own inbox. It doesn't conflict with Resend,
   which uses the `send.` subdomain for its records.

## 7. Check that everything works

- [ ] `https://sametune.app` opens with a padlock
- [ ] `https://sametune.app/healthz` says `ok`
- [ ] **Sign up** with your email, open the link, connect Spotify with the playlist, pick artists, fill in both profiles
- [ ] `sametune status` shows the site running and both timers scheduled
- [ ] `sametune backup` writes a backup
- [ ] The "Test with fake users" button is **not** on the start page (`DEV_FAKE_LOGIN=0`)

## 8. Off-server backups: Litestream to Cloudflare R2

The nightly backups stay on the server, so they're lost with it. [Litestream](https://litestream.io) streams every
database change to a Cloudflare R2 bucket within about 10 seconds. R2's free tier (10 GB, 1 million uploads a month,
no download fees) is plenty; Cloudflare asks for a payment card to turn R2 on.

**In the Cloudflare dashboard:**

1. **R2 Object Storage → Create bucket.** Name `sametune-backups`, location **Specify jurisdiction → European Union**.
   Leave public access off. Copy your **Account ID** from the R2 overview page.
2. **R2 → Manage API tokens → Create Account API token.** Name `litestream`, permission **Object Read & Write**,
   **Apply to specific buckets only** → `sametune-backups`, TTL **Forever**. Copy the **Access Key ID** and
   **Secret Access Key** (shown once). Client IP filtering can stay empty.

**On the server** (version 0.5.19 was current in December 2026; see the
[releases](https://github.com/benbjohnson/litestream/releases); on an ARM server use the `linux-arm64.deb`):

```bash
cd /tmp
curl -fsSLO https://github.com/benbjohnson/litestream/releases/download/v0.5.19/litestream-0.5.19-linux-x86_64.deb
dpkg -i litestream-0.5.19-linux-x86_64.deb && rm litestream-0.5.19-linux-x86_64.deb
cp /opt/sametune/app/deploy/litestream.yml /etc/litestream.yml
nano /etc/litestream.yml
```

Replace `ACCOUNT_ID`, `ACCESS_KEY_ID` and `SECRET_ACCESS_KEY` with your own values, save, then:

```bash
chown root:sametune /etc/litestream.yml
chmod 640 /etc/litestream.yml
mkdir -p /etc/systemd/system/litestream.service.d
cp /opt/sametune/app/deploy/litestream-override.conf /etc/systemd/system/litestream.service.d/override.conf
systemctl daemon-reload
systemctl enable --now litestream
journalctl -u litestream --since "1 min ago" --no-pager
```

The log should show no `ERROR`, and after a minute the bucket has a `sametune/` folder. (The override makes
Litestream run as the `sametune` user, so it never creates root-owned files next to the database.)

**Test a restore** (safe, the site keeps running; repeat every month or two):

```bash
apt-get install -y sqlite3
litestream restore -o /tmp/restore-test.db /var/lib/sametune/sametune.db
sqlite3 /tmp/restore-test.db "PRAGMA integrity_check; SELECT COUNT(*) FROM users;"
sudo -u sametune sqlite3 /var/lib/sametune/sametune.db "SELECT COUNT(*) FROM users;"
rm /tmp/restore-test.db
```

The check prints `ok`, and both user counts should match.

## 9. Before you invite people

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
- Litestream copies every change to Cloudflare R2 within seconds (step 8). Check it now and then with
  `systemctl status litestream`.
- Extra copies: turn on the provider's server backups (step 1), and/or copy the nightly backups to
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

**Restoring from R2 onto a new server** (when the old one is gone):

1. Do steps 1–6 on the new server (setup creates an empty database).
2. Install Litestream and its config as in step 8, but run `systemctl enable litestream` **without** `--now`.
   Starting it before the restore would back up the empty database.
3. Then:
   ```bash
   systemctl stop sametune
   litestream restore -o /tmp/restored.db /var/lib/sametune/sametune.db
   rm -f /var/lib/sametune/sametune.db /var/lib/sametune/sametune.db-wal /var/lib/sametune/sametune.db-shm
   mv /tmp/restored.db /var/lib/sametune/sametune.db
   chown sametune:sametune /var/lib/sametune/sametune.db
   systemctl start litestream sametune
   ```
4. Point the domain's A/AAAA records at the new server.

### If something is wrong

| Problem | Try |
|---|---|
| Site doesn't load | `sametune status`, then `sametune logs` |
| No padlock / HTTPS error | Does the domain point to the server (`ping sametune.app`)? Then `journalctl -u caddy -n 50` |
| "We couldn't open that playlist" | The playlist must be public: in Spotify, ⋯ → Make public (or Add to profile) |
| Every playlist check fails, or artist search finds nothing | `sametune logs`. Check `SPOTIFY_CLIENT_ID`/`SECRET`, and that your Spotify Premium is active |
| No login email arrives | Check the spam folder. Check the SMTP settings (`sametune digest`) |
| With `SPOTIFY_LOGIN=1`: "INVALID_CLIENT: Invalid redirect URI" | The redirect URI in the dashboard must be exactly `https://sametune.app/callback` |
| With `SPOTIFY_LOGIN=1`: "SameTune is in a closed test" | In development mode they must be added under User Management (max 5) |
| No emails arrive | `sametune digest` and look for errors. Check the SMTP settings and the domain verification |
| Litestream log: `tls: handshake failure` with `ACCOUNT_ID` in the address | The placeholder is still in `/etc/litestream.yml`. Put in your Account ID, then `systemctl restart litestream` |
| Litestream log: `AccessDenied` or `SignatureDoesNotMatch` | Wrong keys or endpoint in `/etc/litestream.yml`, or the token isn't allowed on the bucket. Fix, then `systemctl restart litestream` |
