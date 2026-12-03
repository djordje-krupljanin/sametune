// Server-rendered HTML pages. Everything user-provided goes through h() (HTML escaping).
import { config } from './config.js';
import { COUNTRY_NAME, LISTEN_TIMES, MAX_GENRES, SPOTIFY_LAUNCH_YEAR, ZODIAC } from './data.js';

export function h(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const options = (list, selected, placeholder) =>
  (placeholder ? `<option value="">${h(placeholder)}</option>` : '') +
  list.map(([v, label]) => `<option value="${h(v)}"${String(v) === String(selected ?? '') ? ' selected' : ''}>${h(label)}</option>`).join('');

export function layout({ title, user, unseen = 0, reports = null, body, flash = null }) {
  let nav;
  if (user?.complete || user?.confirmed) {
    nav = `<nav>
        <a href="/matches">Matches${unseen ? ` <span class="badge" aria-label="${unseen} new">${unseen}</span>` : ''}</a>
        <a href="/profile">My profile</a>
        ${user.confirmed ? '' : '<a href="/spotify">Verify Spotify</a>'}
        ${reports !== null ? `<a href="/moderate">Reports${reports ? ` <span class="badge" aria-label="${reports} open">${reports}</span>` : ''}</a>` : ''}
        <form method="post" action="/logout"><button class="link">Log out</button></form>
      </nav>`;
  } else if (user) {
    // Account exists, profile not filled in yet
    nav = `<nav>
        <a href="/profile">My profile</a>
        <form method="post" action="/logout"><button class="link">Log out</button></form>
      </nav>`;
  } else {
    nav = `<nav>
        <a href="/#how">How it works</a>
        <a href="/login">Log in</a>
        <a class="btn small-btn" href="/start">Get started</a>
      </nav>`;
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${h(title ? `${title} · SameTune` : 'SameTune')}</title>
  <link rel="stylesheet" href="/style.css">
  <meta name="theme-color" content="#16061a">
  <link rel="preload" href="/fonts/unbounded-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
<body>
  <header class="top">
    <a class="logo" href="/">SameTune</a>
    ${nav}
  </header>
  <main>${flash ? `<p class="notice flash" role="status">${h(flash)}</p>` : ''}${body}</main>
  <footer>
    <a href="/about">About</a> · <a href="/faq">FAQ</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> ·
    ${config.sourceUrl ? `<a href="${h(config.sourceUrl)}" target="_blank" rel="noopener">Open source</a>` : 'Open source'} ·
    Free and non-profit
  </footer>
  <script src="/app.js" defer></script>
</body>
</html>`;
}

// Welcome page for visitors who aren't logged in: same layout as the app, with what SameTune is
export function home({ devLogin, user = null }) {
  // Logged in: the same page, with buttons to where they are in the app
  let actions;
  if (user?.complete) {
    actions = `<a class="btn big" href="/matches">See my matches</a> <a class="btn ghost" href="/profile">Edit my profile</a>`;
  } else if (user) {
    actions = `<a class="btn big" href="/profile">Fill in my profile</a>`;
  } else {
    actions = `<a class="btn big" href="/start">Find my matches</a> <a class="btn ghost" href="/login">Log in</a>`;
  }
  return `
  <section class="home-hero">
    <div class="home-text">
      <h1>Find your musical soulmate</h1>
      <p class="lead-left">Someone who listens to the same tunes as you.</p>
      <p>SameTune finds people with the same taste in music. Tell us the artists and genres you love and a bit about
        yourself. We look for <strong>someone like you</strong> and, if you describe one, for <strong>the soulmate you'd love
        to find</strong>. When someone fits, we let you know.</p>
      <div class="row">${actions}</div>
      ${devLogin && !user ? '<p><a class="btn ghost small-btn" href="/dev/login">Test with fake users (dev mode)</a></p>' : ''}
    </div>
    ${record()}
  </section>
  <p class="liner">If you both say "I'd like to connect", you each decide whether to share your Spotify username. Nothing else is
    shown, and there's no chat. Free, non-profit, no ads, no tracking.</p>
  <h2 id="how">How it works</h2>
  <ol class="tracklist">
    <li><span>1</span><div><h3>Add your Wrapped</h3><p>Pick two screenshots: your Spotify Wrapped summary and your Audio Twin. We read them right on your phone and fill in your profile.</p></div></li>
    <li><span>2</span><div><h3>See your matches</h3><p>Right away, no account needed.</p></div></li>
    <li><span>3</span><div><h3>Save with your email</h3><p>To keep your profile and hear about new matches. We email you a link and a code. No password needed.</p></div></li>
    <li><span>4</span><div><h3>Verify and connect</h3><p>Before you say "I'd like to connect", make a playlist with a name we give you. That proves your Spotify account is yours.</p></div></li>
  </ol>`;
}

// The spinning record on the welcome page (decoration only)
function record() {
  const grooves = [125, 114, 103, 92, 81, 70, 60].map((r) => `<circle cx="185" cy="168" r="${r}"/>`).join('');
  return `<div class="record" aria-hidden="true">
      <svg viewBox="0 0 400 330" focusable="false">
        <defs>
          <radialGradient id="rec-glow"><stop offset="0" stop-color="#ff2e93" stop-opacity=".45"/><stop offset="1" stop-color="#ff2e93" stop-opacity="0"/></radialGradient>
          <linearGradient id="rec-label" x1="0" x2="1"><stop offset="0" stop-color="#ff2e93"/><stop offset="1" stop-color="#ff7a3d"/></linearGradient>
        </defs>
        <circle cx="185" cy="168" r="165" fill="url(#rec-glow)"/>
        <g class="spin">
          <circle cx="185" cy="168" r="135" fill="#0b020d"/>
          <g fill="none" stroke="#2c0e31" stroke-width="1.2">${grooves}</g>
          <path d="M185 43 A125 125 0 0 1 300 120" stroke="#ff6fb5" stroke-width="3" fill="none" opacity=".45"/>
          <circle cx="185" cy="168" r="46" fill="url(#rec-label)"/>
          <text x="185" y="164" text-anchor="middle">SAME</text>
          <text x="185" y="182" text-anchor="middle">TUNE</text>
          <circle cx="185" cy="168" r="4" fill="#16061a"/>
        </g>
        <circle cx="350" cy="50" r="18" fill="#3d1840"/><circle cx="350" cy="50" r="7" fill="#ffe4f2"/>
        <path d="M350 50 L342 190 L290 236" stroke="#ffe4f2" stroke-width="5" fill="none" stroke-linecap="round"/>
        <rect x="274" y="228" width="26" height="14" rx="3" transform="rotate(-42 287 235)" fill="#ff7a3d"/>
      </svg>
    </div>`;
}

// Log in: enter the email, get a link and a code. (New people start at /start instead.)
export function emailLogin({ email = '', error = null } = {}) {
  return `
  <section class="card narrow">
    <h1>Log in</h1>
    <p class="muted">Enter your email address. We'll send you a link and a 6-digit code to log in. No password needed.</p>
    ${error ? `<div class="errors" role="alert"><p>${h(error)}</p></div>` : ''}
    <form method="post" action="/login" class="paste-form">
      <input type="email" name="email" value="${h(email)}" required maxlength="200" autocomplete="email"
        placeholder="you@example.com" aria-label="Email address">
      <button class="btn">Send me a login email</button>
    </form>
    <p class="small">New here? <a href="/start">Find your matches</a>, no account needed.</p>
  </section>`;
}

// After asking for an email: open the link on the device reading the email, or type its code here
export function checkInbox(email, { error = null, saving = false } = {}) {
  return `
  <section class="card narrow">
    <h1>Check your inbox</h1>
    <p>We sent an email to <strong>${h(email)}</strong>.${saving ? ' Your profile is saved as soon as you use the link or code in it.' : ''}</p>
    <p><strong>Reading it on this device?</strong> Open the link in it.</p>
    <p><strong>Reading it on another device, like your phone?</strong> Type the 6-digit code here:</p>
    ${error ? `<div class="errors" role="alert"><p>${h(error)}</p></div>` : ''}
    <form method="post" action="/login/code" class="paste-form">
      <input type="hidden" name="email" value="${h(email)}">
      <input name="code" required inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" autocomplete="one-time-code"
        placeholder="123456" aria-label="6-digit code">
      <button class="btn">${saving ? 'Save my profile' : 'Log in'}</button>
    </form>
    <p class="muted small">The link and code work once, for 30 minutes. Nothing there? Check your spam folder,
      or ${saving ? 'go back and try again' : '<a href="/login">ask for a new one</a>'} in a minute.</p>
  </section>`;
}

export function loginLink(token) {
  return `
  <section class="card narrow center">
    <h1>Continue to SameTune</h1>
    <form method="post" action="/login/link">
      <input type="hidden" name="token" value="${h(token)}">
      <button class="btn big">Continue</button>
    </form>
  </section>`;
}

// Step 2: connect the Spotify account with a playlist named with a code (explains why first)
export function verify({ name, configured, spotifyLogin = false, link = '', error = null }) {
  if (!configured) {
    return `<section class="card narrow"><h1>Not set up yet</h1>
      <p>Spotify isn't set up yet: add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to <code>.env</code>.</p></section>`;
  }
  return `
  <section class="card narrow verify">
    <h1>Verify your Spotify account</h1>
    <p>The last step before you can say "I'd like to connect". Verified people get a ✓ on their matches and are
      shown first.</p>
    <div class="why">
      <h2>Why a playlist?</h2>
      <p>When you and a match both say yes, you can share your Spotify username. So we must be sure the account is
        really yours, and that nobody can pretend to be you.</p>
      <p>Only the owner of a Spotify account can create playlists in it. When a playlist with the name below shows up in
        your account, we know it's yours. No Spotify password needed: we only read the playlist's name and owner, and you
        can delete it afterwards.</p>
    </div>
    ${error ? `<div class="errors" role="alert"><p>${h(error)}</p></div>` : ''}
    <ol class="verify-steps">
      <li>
        <strong>Copy this name</strong>
        <div class="code-row">
          <code class="code" id="playlist-name">${h(name)}</code>
          <button type="button" class="btn small-btn" data-copy="#playlist-name">Copy</button>
        </div>
      </li>
      <li>
        <strong>In Spotify, create a new playlist with that name.</strong>
        <small>It can be empty. You can also rename a playlist you already have.</small>
      </li>
      <li>
        <strong>Paste the playlist's link here</strong>
        <small>In the playlist, tap ⋯ → Share → Copy link.</small>
        <form method="post" action="/spotify" class="paste-form">
          <input name="link" value="${h(link)}" required autocomplete="off" inputmode="url"
            placeholder="https://open.spotify.com/playlist/…" aria-label="Link to the playlist">
          <button class="btn">Check</button>
        </form>
      </li>
    </ol>
    <p class="muted small">You only do this once. Each Spotify account can only be connected to one SameTune account.</p>
    ${spotifyLogin ? '<p class="small">Or <a href="/spotify/login">connect with "Log in with Spotify"</a> (only works for invited test accounts).</p>' : ''}
  </section>`;
}

export function message(title, text, link = { href: '/', label: 'Back to start' }) {
  return `<section class="card narrow"><h1>${h(title)}</h1><p>${h(text)}</p><a class="btn" href="${h(link.href)}">${h(link.label)}</a></section>`;
}

// Top genres: chips plus a search over Spotify's genre names, like the artists (see public/app.js)
function genrePicker(selected) {
  return `
    <div class="genre-picker" data-max="${MAX_GENRES}">
      <ul class="chips" aria-live="polite">${selected.map((g) => `
        <li><input type="hidden" name="genre" value="${h(g)}"><span>${h(g)}</span>
          <button type="button" class="chip-x" aria-label="Remove ${h(g)}">×</button></li>`).join('')}
      </ul>
      <input type="search" class="genre-q" placeholder="Search for a genre, e.g. indie pop…" autocomplete="off" aria-label="Search for a genre to add">
      <ul class="results" aria-live="polite"></ul>
    </div>`;
}

// A city field with suggestions while typing; the country comes with the city (see public/app.js)
function cityField({ name, value, required, placeholder }) {
  return `
    <input name="${name}" class="city-q" list="${name}-list" ${required ? 'required ' : ''}maxlength="120" autocomplete="off"
      value="${h(value)}" placeholder="${h(placeholder)}">
    <datalist id="${name}-list"></datalist>`;
}

// The list of artists someone listens to: chips with a remove button, plus a search to add more (see public/app.js)
function myArtists(artists) {
  return `
    <div class="my-artists">
      <ul class="chips" aria-live="polite">${artists.map((a) => `
        <li><input type="hidden" name="artist" value="${h(a.id)}"><span>${h(a.name)}</span>
          <button type="button" class="chip-x" aria-label="Remove ${h(a.name)}">×</button></li>`).join('')}
      </ul>
      <input type="search" class="artist-q" placeholder="Search for an artist to add…" autocomplete="off" aria-label="Search for an artist to add">
      <ul class="results" aria-live="polite"></ul>
    </div>`;
}

// A <select> of the user's artists plus a live Spotify search (see public/app.js)
function artistPicker({ field, topArtists, selected, selectedName, placeholder, required }) {
  const opts = topArtists.map((a) => [a.id, a.name]);
  if (selected && !opts.some(([id]) => id === selected)) opts.unshift([selected, selectedName || selected]);
  return `
    <div class="artist-picker">
      <select name="${field}" aria-label="${h(placeholder)}"${required ? ' required' : ''}>${options(opts, selected, placeholder)}</select>
      <input type="hidden" name="${field}_name" value="${h(selectedName || '')}">
      <label class="inline">Not in the list? Search:
        <input type="search" class="artist-q" placeholder="Artist name" autocomplete="off">
      </label>
      <ul class="results" aria-live="polite"></ul>
    </div>`;
}

// Genres come as an array from the form, or comma-separated from the database
const genreValues = (g) => (Array.isArray(g) ? g : String(g || '').split(',').filter(Boolean));

// The profile form. user = null: a visitor on /start, who sees their matches first and saves with an email later.
export function profileForm({ user, topArtists, values, errors = [], favName }) {
  const v = values;
  const visitor = !user;
  const year = new Date().getFullYear();
  const birthYears = [];
  for (let y = year - config.minAge; y >= year - 100; y--) birthYears.push([y, y]);
  const sinceYears = [];
  for (let y = year; y >= SPOTIFY_LAUNCH_YEAR; y--) sinceYears.push([y, y]);
  const ages = [];
  for (let a = config.minAge; a <= 100; a++) ages.push([a, a]);

  return `
  <section class="card">
    <h1>${visitor ? 'Find your musical soulmate' : user.complete ? 'Your profiles' : 'Tell us about you'}</h1>
    ${visitor
      ? `<p class="muted">Start with two screenshots from your Spotify Wrapped, check the form, and see your possible matches
      right away. No account needed: you only give us your email if you want to save your profile.</p>`
      : `<p class="muted">Signed in as <strong>${user.spotify_id ? `@${h(user.spotify_id)}` : h(user.email || '')}</strong>.
      We look for <strong>someone like you</strong> and, if you describe one, for <strong>your soulmate</strong>.</p>`}
    ${errors.length ? `<div class="errors" role="alert"><ul>${errors.map((e) => `<li>${h(e)}</li>`).join('')}</ul></div>` : ''}
    ${wrappedFill()}
    <form method="post" action="${visitor ? '/start' : '/profile'}">
      <fieldset class="profile-block">
        <legend>1 · About you <span class="muted">(used for "someone like me")</span></legend>
        <div class="form">
          <label class="full">Closest big city to where you live now
            ${cityField({ name: 'city', value: v.city_label, required: true, placeholder: 'Start typing, e.g. Copenhagen' })}
            <small>Pick it from the suggestions. The country comes with it.</small>
          </label>
          <label>Year you were born
            <select name="birth_year" required>${options(birthYears, v.birth_year, 'Choose…')}</select>
            <small>Only your age is shown to matches. You must be at least ${config.minAge}.</small>
          </label>
          <label>Star sign
            <select name="zodiac" required>${options(ZODIAC, v.zodiac, 'Choose…')}</select>
          </label>
          <label>When do you usually listen?
            <select name="listen_time" required>${options(LISTEN_TIMES, v.listen_time, 'Choose…')}</select>
          </label>
          <label>Using Spotify since
            <select name="since_year" required>${options(sinceYears, v.since_year, 'Choose…')}</select>
          </label>
          <div class="full">
            <span class="label">Artists you listen to most</span>
            <small>Add at least 3, up to 50. The more, the better. Your matches always share at least one.</small>
            ${myArtists(topArtists)}
          </div>
          <div class="full">
            <span class="label">Your top genres <span class="muted">(optional, up to ${MAX_GENRES})</span></span>
            <small>Find them in your <strong>Spotify Wrapped 2026</strong> in the Spotify app, then search for them here.
              Shared genres count for "someone like me".</small>
            ${genrePicker(genreValues(v.genres))}
          </div>
          <div class="full">
            <span class="label">Favourite artist</span>
            ${artistPicker({
              field: 'fav_artist', topArtists, selected: v.fav_artist,
              selectedName: v.fav_artist_name || favName, placeholder: 'Choose one of your artists…', required: true,
            })}
          </div>
        </div>
      </fieldset>

      <fieldset class="profile-block soulmate" id="soulmate">
        <legend>2 · Your soulmate <span class="muted">(optional, used for "someone I describe")</span></legend>
        <p class="muted">Describe the person you'd love to find, or leave it empty to only look for people like you.
          Empty fields mean "any".</p>
        <div class="form">
          <label class="full">Closest big city to where they live
            ${cityField({ name: 'twin_city', value: v.twin_city_label, required: false, placeholder: 'Any city' })}
          </label>
          <label>Age
            <span class="range">
              <select name="twin_age_min" aria-label="Youngest age">${options(ages, v.twin_age_min, 'Any')}</select>
              <span>to</span>
              <select name="twin_age_max" aria-label="Oldest age">${options(ages, v.twin_age_max, 'Any')}</select>
            </span>
            <small>For safety, only similar ages are matched: the younger someone is, the smaller the gap.
              Under-18s only match with other under-18s.</small>
          </label>
          <label>Star sign
            <select name="twin_zodiac">${options(ZODIAC, v.twin_zodiac, 'Any star sign')}</select>
          </label>
          <label>Usually listens
            <select name="twin_listen_time">${options(LISTEN_TIMES, v.twin_listen_time, 'Any time')}</select>
          </label>
          <label>Using Spotify since
            <select name="twin_since_year">${options(sinceYears, v.twin_since_year, 'Any year')}</select>
          </label>
          <label class="full">Artist both of you listen to
            <select name="twin_artist" class="own-artists">${options(topArtists.map((a) => [a.id, a.name]), v.twin_artist, 'Any of your artists')}</select>
            <small>One of your artists that they should love too.</small>
          </label>
        </div>
      </fieldset>

      <fieldset class="profile-block">
        <legend>Notifications</legend>
        ${visitor ? '' : `<p class="fixed-line">Your email: <strong>${h(user.email || 'none')}</strong> <span class="muted">(your login, never shown to anyone)</span></p>`}
        ${user?.email && !user.email_verified
          ? `<p class="email-status">Not confirmed yet: check your inbox (and spam) for our link.
              <button class="link" formaction="/profile/resend-email" formnovalidate>Send the link again</button></p>`
          : ''}
        <label class="check"><input type="checkbox" name="notify_email"${v.notify_email ? ' checked' : ''}> Email me when I get a possible match</label>
        <small>At most one short summary a day. New matches always show up here too.${visitor ? ' You give us your email when you save your profile.' : ''}</small>
      </fieldset>

      ${user?.terms_accepted_at ? '' : `
      <label class="check agree"><input type="checkbox" name="agree" required${v.agree ? ' checked' : ''}>
        <span>I'm at least ${config.minAge} years old and I agree to the <a href="/terms" target="_blank">terms</a> and the <a href="/privacy" target="_blank">privacy policy</a>.</span></label>`}
      <div class="row">
        <button class="btn big">${visitor ? 'Show my matches' : user.complete ? 'Save and look for matches' : 'Find my musical soulmate'}</button>
      </div>
    </form>
  </section>
  ${user?.complete ? `
  <section class="card danger-zone">
    <h2>Delete my account</h2>
    <p>Deletes your profile, artists and matches right away. You can't undo this.</p>
    <form method="post" action="/account/delete" data-confirm="Delete your SameTune account for good?">
      <button class="btn danger">Delete my account</button>
    </form>
  </section>` : ''}`;
}

// "Fill this in from Spotify Wrapped": screenshots are read in the browser (public/wrapped.js), never uploaded.
// Hidden until the script shows it, so people without JavaScript just see the form.
function wrappedFill() {
  return `
    <section class="wrapped-fill" data-wrapped hidden>
      <h2>Fill this in from Spotify Wrapped</h2>
      <p>Pick two screenshots from your <strong>Spotify Wrapped</strong>: your summary and your Audio Twin. We read them
        right here on your device: the pictures are never uploaded. Then check what we found below.</p>
      <label class="shot">
        <input type="file" accept="image/*" multiple>
        <span class="btn">Pick screenshots</span>
        <small>Your Wrapped summary (top artists and genre) fills in "About you". Your Audio Twin (city, age, star
          sign) fills in "Your soulmate". You can pick both at once.</small>
      </label>
      <p class="wrapped-status" role="status" aria-live="polite"></p>
      <p class="muted small">Works with Wrapped in English and German. The first time takes a few seconds: your
        device downloads the text reader (about 8 MB).</p>
    </section>`;
}

function ageOf(birthYear) {
  return new Date().getFullYear() - birthYear;
}

// Shown once both said "I'd like to connect": each person decides what to share.
function mutualPanel(m) {
  const theirs = m.theirShare
    ? '<p class="share-line ok">✓ They shared their Spotify username with you (see above).</p>'
    : '<p class="share-line">They haven\'t shared their Spotify username. That\'s their choice; maybe later.</p>';
  const mine = m.myShare
    ? `<form method="post" action="/matches/${m.id}/share" class="share-form">
        <p class="share-line ok">✓ You're sharing your Spotify username with them.</p>
        <button class="link" name="share" value="off">Stop sharing</button>
      </form>`
    : `<form method="post" action="/matches/${m.id}/share" class="share-form"
          data-confirm="Share your Spotify username with this person? They'll be able to open your Spotify profile.">
        <button class="btn small-btn" name="share" value="on">Share my Spotify username</button>
        <small>Only if you want to. They'll see your Spotify profile, so check your Spotify privacy settings first.</small>
      </form>`;
  return `
    <div class="mutual">
      <p class="status ok">It's mutual! 🎉 You both said yes.</p>
      ${theirs}
      ${mine}
    </div>`;
}

const VIEW_LABELS = { both: 'Both', like: 'Someone like me', described: 'Someone I describe' };

export function matches({ list, view, counts, searching = false, reportReasons = [], meVerified = true, unverifiedDays = 14 }) {
  const searchingNote = (searching
    ? '<p class="notice">Still looking for matches with your new profile. Refresh in a moment.</p>'
    : '') + (meVerified ? '' : `
    <section class="card verify-nudge">
      <h2>Verify your Spotify to connect</h2>
      <p>You can look around already. To say "I'd like to connect", show us your Spotify account is yours: it takes
        a minute. Verified people get a ✓ and are shown first. If you don't verify within ${unverifiedDays} days, others
        stop seeing you.</p>
      <a class="btn" href="/spotify">Verify my Spotify</a>
    </section>`);
  const filter = `
    <nav class="filter" aria-label="Show matches from">
      ${Object.entries(VIEW_LABELS).map(([key, label]) => `
        <a href="/matches?view=${key}"${key === view ? ' class="active" aria-current="page"' : ''}>${label} <span>${counts[key]}</span></a>`).join('')}
    </nav>`;

  if (!list.length) {
    return `
    <h1>Your possible musical soulmates</h1>
    ${filter}
    ${searchingNote}
    <section class="card narrow center">
      <h2>No soulmates here yet</h2>
      <p>We look again every time someone joins. New matches show up here, and by email if you turned that on.</p>
      <p class="muted">Tip: share SameTune with friends. Every new person improves everyone's chances.</p>
    </section>`;
  }

  return `
  <h1>Your possible musical soulmates</h1>
  ${filter}
  ${searchingNote}
  <div class="matches">
    ${list.map((m, i) => {
      const o = m.other;
      const place = `Lives in ${o.city}, ${COUNTRY_NAME[o.country] || o.country}`;
      // Their username is only shown if THEY chose to share it with you, after a mutual yes
      const revealed = m.mutual && m.theirShare;
      const closest = i === 0 && !m.foundByThem;

      let title;
      if (m.foundByThem) title = 'Someone who might like your taste';
      else if (m.fitsBoth) title = 'Like you, and like the soulmate you described';
      else if (m.kind === 'like') title = 'A listener just like you';
      else title = 'Fits the soulmate you described';

      let actions;
      if (m.mutual) actions = mutualPanel(m);
      else if (m.mine === 1) actions = '<p class="status">You said yes. Waiting for them.</p>';
      else actions = `
        <form method="post" action="/matches/${m.id}/respond" class="row">
          <button class="btn" name="answer" value="yes">${meVerified ? 'I\'d like to connect' : 'Verify and connect'}</button>
          <button class="btn ghost" name="answer" value="no">Not interested</button>
        </form>`;

      return `
      <article class="match${m.isNew ? ' new' : ''}${closest ? ' closest' : ''}" id="match-${m.id}">
        <div class="score" style="--p:${m.score}" title="${m.kind === 'like' ? 'How much they are like you' : 'How well they fit the soulmate you described'}"><span>${m.score}%</span></div>
        <div class="body">
          <div class="pills">
            ${o.confirmed ? '<span class="pill verified" title="Their Spotify account is verified">✓ Verified</span>'
              : '<span class="pill unverified" title="They haven\'t verified their Spotify account yet">Not verified yet</span>'}
            ${closest ? '<span class="pill closest-pill">Your closest soulmate</span>' : ''}
            ${m.isNew ? '<span class="pill">New</span>' : ''}
            ${m.foundByThem ? '<span class="pill soft">They\'re looking for someone like you</span>'
              : m.fitsBoth ? '<span class="pill soft">Fits both searches</span>'
              : `<span class="pill soft">${m.kind === 'like' ? 'Someone like me' : 'Someone I describe'}</span>`}
          </div>
          ${revealed
            ? `<h2>${h(o.display_name)} <a href="${h(o.profile_url)}" target="_blank" rel="noopener">@${h(o.spotify_id)} ↗</a></h2>`
            : `<h2>${m.mutual ? 'Your musical soulmate' : title}</h2>`}
          <p class="muted">${h(place)} · ${ageOf(o.birth_year)} years old</p>
          <p class="both-scores">Like you: <strong>${m.like}%</strong> · Fits your description: <strong>${m.desc}%</strong>
            ${m.foundByThem ? ` · You fit their description: <strong>${m.theirDesc}%</strong>` : ''}</p>
          <ul class="reasons">${m.reasons.map((r) => `<li>${h(r)}</li>`).join('')}</ul>
          ${actions}
          <details class="safety">
            <summary>Block or report</summary>
            <form method="post" action="/matches/${m.id}/block" data-confirm="Block this person? You won't see each other again.">
              <label>Reason (only needed for a report)
                <select name="reason">${options(reportReasons, '', 'Choose…')}</select>
              </label>
              <div class="row">
                <button class="btn ghost small-btn" name="kind" value="block">Block</button>
                <button class="btn danger small-btn" name="kind" value="report">Report and block</button>
              </div>
              <small>Blocking is permanent, and they aren't told. Reports go to the people running SameTune.</small>
            </form>
          </details>
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

// A visitor's possible matches, before they have an account (/start). Nothing is saved yet: the profile
// comes along as a signed draft in the two forms. No buttons on the cards: connecting needs an account.
export function preview({ list, draft, email = '', error = null }) {
  const save = `
    <section class="card save-box" id="save">
      <h2>${list.length ? 'Save your profile to keep them' : 'Save your profile'}</h2>
      <p>Nothing is saved yet. To keep your profile, be found by others and hear about new matches, enter your email.
        We send you a link and a 6-digit code. No password needed.</p>
      ${error ? `<div class="errors" role="alert"><p>${h(error)}</p></div>` : ''}
      <form method="post" action="/start/save" class="paste-form">
        <input type="hidden" name="draft" value="${h(draft)}">
        <input type="email" name="email" value="${h(email)}" required maxlength="200" autocomplete="email"
          placeholder="you@example.com" aria-label="Email address">
        <button class="btn">Save my profile</button>
      </form>
      <p class="muted small">Your email is only used to log in and, if you want, to tell you about matches. Nobody else sees it.</p>
      <form method="post" action="/start/edit">
        <input type="hidden" name="draft" value="${h(draft)}">
        <button class="link">Change my answers</button>
      </form>
    </section>`;

  if (!list.length) {
    return `
    <h1>Your possible musical soulmates</h1>
    <section class="card narrow center">
      <h2>No soulmates here yet</h2>
      <p>Nobody fits you well enough right now. Save your profile and we'll look again every time someone joins.</p>
      <p class="muted">Tip: share SameTune with friends. Every new person improves everyone's chances.</p>
    </section>
    ${save}`;
  }

  return `
  <h1>Your possible musical soulmates</h1>
  <p class="muted">${list.length} ${list.length === 1 ? 'person fits' : 'people fit'} you right now. Save your profile to say
    "I'd like to connect" and to hear about new matches.</p>
  ${save}
  <div class="matches">
    ${list.map((m, i) => {
      const o = m.other;
      const closest = i === 0 && !m.foundByThem;
      let title;
      if (m.foundByThem) title = 'Someone who might like your taste';
      else if (m.fitsBoth) title = 'Like you, and like the soulmate you described';
      else if (m.kind === 'like') title = 'A listener just like you';
      else title = 'Fits the soulmate you described';
      return `
      <article class="match${closest ? ' closest' : ''}">
        <div class="score" style="--p:${m.score}"><span>${m.score}%</span></div>
        <div class="body">
          <div class="pills">
            ${o.confirmed ? '<span class="pill verified">✓ Verified</span>' : '<span class="pill unverified">Not verified yet</span>'}
            ${closest ? '<span class="pill closest-pill">Your closest soulmate</span>' : ''}
          </div>
          <h2>${title}</h2>
          <p class="muted">${h(`Lives in ${o.city}, ${COUNTRY_NAME[o.country] || o.country}`)} · ${ageOf(o.birth_year)} years old</p>
          <p class="both-scores">Like you: <strong>${m.like}%</strong> · Fits your description: <strong>${m.desc}%</strong></p>
          <ul class="reasons">${m.reasons.map((r) => `<li>${h(r)}</li>`).join('')}</ul>
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

// The lock in front of the test-user page: email → 6-digit code
export function devGate({ asked = false, error = null } = {}) {
  const sendForm = `
    <form method="post" action="/dev/code/send" class="paste-form">
      <input type="email" name="email" required maxlength="200" autocomplete="email" aria-label="Email address" placeholder="you@example.com">
      <button class="btn">Send code</button>
    </form>`;
  return `
  <section class="card narrow">
    <h1>Dev login</h1>
    <p class="muted">Only for the person running this server. Enter your address to get a 6-digit code.</p>
    ${error ? `<div class="errors" role="alert"><p>${h(error)}</p></div>` : ''}
    ${asked ? `
    <p>If that address may use this page, a code is on its way. It works for 10 minutes.</p>
    <form method="post" action="/dev/code" class="paste-form">
      <input name="code" required inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" autocomplete="one-time-code"
        placeholder="123456" aria-label="6-digit code" autofocus>
      <button class="btn">Unlock</button>
    </form>
    <details class="small"><summary>Send a new code</summary>${sendForm}</details>` : sendForm}
  </section>`;
}

export function devLogin(users) {
  return `
  <section class="card">
    <h1>Dev mode: log in as a test user</h1>
    <p class="muted">Only available when DEV_FAKE_LOGIN=1, unlocked with your emailed code for 12 hours. Run <code>npm run seed</code> to create fake users.</p>
    <form method="post" action="/dev/new"><button class="btn">Create a brand new test user</button></form>
    <ul class="dev-users">
      ${users.map((u) => `<li><form method="post" action="/dev/login/${u.id}"><button class="link">${u.spotify_id ? `@${h(u.spotify_id)}` : h(u.email || `account ${u.id}`)}</button></form>
        <span class="muted">${h(u.city || 'no profile yet')} · ${u.match_count} matches</span></li>`).join('')}
    </ul>
  </section>`;
}

// Moderators: the open reports, grouped per reported username. Nothing else from the database.
export function moderate(reports) {
  if (!reports.length) {
    return `<h1>Reports</h1><section class="card narrow center"><h2>No open reports</h2><p class="muted">Nothing to do right now.</p></section>`;
  }
  return `
  <h1>Reports</h1>
  <p class="muted">Open reports, most reported first. You only see what you need to decide. Banning deletes the account
    and stops that Spotify username from signing up again.</p>
  <div class="matches">
    ${reports.map((r) => `
    <article class="match">
      <div class="body">
        <h2>@${h(r.reported)} ${r.profile_url ? `<a href="${h(r.profile_url)}" target="_blank" rel="noopener">Spotify profile ↗</a>`
          : `<span class="muted">${r.reported.startsWith('account:') ? '(Spotify not verified yet)' : '(account already deleted)'}</span>`}</h2>
        <p><strong>${r.reports} report${r.reports === 1 ? '' : 's'}</strong>: ${h(r.reasons.join(', '))}</p>
        <p class="muted">First ${h(r.first)} · last ${h(r.last)} (UTC)</p>
        <div class="row">
          <form method="post" action="/moderate/dismiss">
            <input type="hidden" name="spotify_id" value="${h(r.reported)}">
            <button class="btn ghost small-btn">Dismiss (no action)</button>
          </form>
          <form method="post" action="/moderate/ban" class="row" data-confirm="Ban @${h(r.reported)}? This deletes their account for good.">
            <input type="hidden" name="spotify_id" value="${h(r.reported)}">
            <input name="reason" maxlength="200" placeholder="Reason (kept with the ban)" aria-label="Reason for the ban">
            <button class="btn danger small-btn">Ban</button>
          </form>
        </div>
      </div>
    </article>`).join('')}
  </div>`;
}
