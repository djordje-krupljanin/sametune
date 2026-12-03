// Server-rendered HTML pages. Everything user-provided goes through h() (HTML escaping).
import { config } from './config.js';
import { CITIES, COUNTRIES, COUNTRY_NAME, GENRE_GROUPS, LISTEN_TIMES, MAX_GENRES, SPOTIFY_LAUNCH_YEAR, ZODIAC, genreLabel } from './data.js';

export function h(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const options = (list, selected, placeholder) =>
  (placeholder ? `<option value="">${h(placeholder)}</option>` : '') +
  list.map(([v, label]) => `<option value="${h(v)}"${String(v) === String(selected ?? '') ? ' selected' : ''}>${h(label)}</option>`).join('');

export function layout({ title, user, unseen = 0, body, flash = null }) {
  let nav;
  if (user?.confirmed) {
    nav = `<nav>
        <a href="/matches">Matches${unseen ? ` <span class="badge" aria-label="${unseen} new">${unseen}</span>` : ''}</a>
        <a href="/profile">My profile</a>
        <form method="post" action="/logout"><button class="link">Log out</button></form>
      </nav>`;
  } else if (user) {
    // Account exists, Spotify not connected yet
    nav = `<nav>
        <a href="/spotify">Connect Spotify</a>
        <form method="post" action="/logout"><button class="link">Log out</button></form>
      </nav>`;
  } else {
    nav = `<nav>
        <a href="/#how">How it works</a>
        <a href="/login">Log in</a>
        <a class="btn small-btn" href="/signup">Sign up</a>
      </nav>`;
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${h(title ? `${title} · SameTune` : 'SameTune')}</title>
  <link rel="stylesheet" href="/style.css">
  <meta name="theme-color" content="#110c11">
  <link rel="icon" href="data:,">
</head>
<body>
  <header class="top">
    <a class="logo" href="/">SameTune</a>
    ${nav}
  </header>
  <main>${flash ? `<p class="notice flash" role="status">${h(flash)}</p>` : ''}${body}</main>
  <footer>
    <a href="/about">About</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> ·
    ${config.sourceUrl ? `<a href="${h(config.sourceUrl)}" target="_blank" rel="noopener">Open source</a>` : 'Open source'} ·
    Free and non-profit · Not affiliated with Spotify.
  </footer>
  <script src="/app.js" defer></script>
</body>
</html>`;
}

// Welcome page for visitors who aren't logged in: same layout as the app, with what SameTune is
export function home({ devLogin }) {
  return `
  <h1>Find your music twin</h1>
  <section class="card intro">
    <p class="lead-left">Somewhere out there, someone listens <em>exactly</em> like you.</p>
    <p>SameTune finds people with the same taste in music. You tell us the artists and genres you love and a little about
      yourself, and we compare you with everyone else: we look for <strong>someone like you</strong> and for
      <strong>the twin you describe</strong> at the same time. When someone fits, we let you know.</p>
    <p>If you both say "I'd like to connect", you each decide whether to share your Spotify username. Nothing else is
      ever shown, and there's no chat. Free, non-profit, no ads, no tracking.</p>
    <div class="row">
      <a class="btn big" href="/signup">Sign up</a>
      <a class="btn ghost" href="/login">Log in</a>
    </div>
    ${devLogin ? '<p><a class="btn ghost small-btn" href="/dev/login">Test with fake users (dev mode)</a></p>' : ''}
  </section>
  <h2 id="how">How it works</h2>
  <section class="steps four">
    <div><span>1</span><h3>Sign up with your email</h3><p>We send you a link to confirm it. No password to remember.</p></div>
    <div><span>2</span><h3>Connect your Spotify</h3><p>Create a playlist with a name we give you. It proves the account is yours, so nobody can pretend to be you.</p></div>
    <div><span>3</span><h3>Fill in your profiles</h3><p>Your artists, your top genres from Spotify Wrapped, a bit about you, and the twin you'd love to find.</p></div>
    <div><span>4</span><h3>Get matched</h3><p>We tell you when someone fits. The more people join, the better everyone's chances.</p></div>
  </section>`;
}

// Sign up and log in: the same email form (the link creates the account if the address is new)
export function emailLogin({ mode = 'login', email = '', error = null } = {}) {
  const signup = mode === 'signup';
  return `
  <section class="card narrow">
    <h1>${signup ? 'Create your account' : 'Log in'}</h1>
    <p class="muted">${signup
      ? 'Enter your email address. We\'ll send you a link: opening it confirms the address and creates your account. No password needed.'
      : 'Enter the email address of your account and we\'ll send you a link to log in. No password needed.'}</p>
    ${error ? `<div class="errors" role="alert"><p>${h(error)}</p></div>` : ''}
    <form method="post" action="/login" class="paste-form">
      <input type="hidden" name="mode" value="${signup ? 'signup' : 'login'}">
      <input type="email" name="email" value="${h(email)}" required maxlength="200" autocomplete="email"
        placeholder="you@example.com" aria-label="Email address">
      <button class="btn">Send me a link</button>
    </form>
    ${signup ? '<p class="muted small">Your email is only used to log in and, if you want, to tell you about matches. It\'s never shown to anyone. See the <a href="/privacy">privacy policy</a> and <a href="/terms">terms</a>.</p>' : ''}
    <p class="small">${signup ? 'Already have an account? <a href="/login">Log in</a>' : 'New here? <a href="/signup">Create an account</a>'}</p>
  </section>`;
}

export function checkInbox(email) {
  return `
  <section class="card narrow">
    <h1>Check your inbox</h1>
    <p>We sent a link to <strong>${h(email)}</strong>. Open it within 30 minutes to continue.</p>
    <p class="muted">Nothing there? Look in your spam folder, or <a href="/login">try again</a> in a minute.</p>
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
    <h1>Connect your Spotify account</h1>
    <div class="why">
      <h2>Why a playlist?</h2>
      <p>When you and a match both say yes, you can choose to share your Spotify username. So we need to be sure it's
        really yours, and that nobody can sign up pretending to be you.</p>
      <p>Only the owner of a Spotify account can create playlists in it. If a playlist with the name below shows up in
        your account, we know it's yours. No Spotify password or login needed: we only read the playlist's name and who
        owns it, and you can delete it right after.</p>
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
        <small>It can stay empty. Already made one? Just rename it.</small>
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
    <p class="muted small">You only do this once. Each Spotify account can be connected to one SameTune account.</p>
    ${spotifyLogin ? '<p class="small">Or <a href="/spotify/login">connect with "Log in with Spotify"</a> (only works for invited test accounts).</p>' : ''}
  </section>`;
}

export function message(title, text, link = { href: '/', label: 'Back to start' }) {
  return `<section class="card narrow"><h1>${h(title)}</h1><p>${h(text)}</p><a class="btn" href="${h(link.href)}">${h(link.label)}</a></section>`;
}

// Top genres: chips plus a dropdown of Spotify genre names, grouped (see public/app.js)
function genrePicker(selected) {
  const groups = GENRE_GROUPS.map(([group, list]) =>
    `<optgroup label="${h(group)}">${list.map((g) => `<option value="${h(g)}">${h(genreLabel(g))}</option>`).join('')}</optgroup>`).join('');
  return `
    <div class="genre-picker" data-max="${MAX_GENRES}">
      <ul class="chips" aria-live="polite">${selected.map((g) => `
        <li><input type="hidden" name="genre" value="${h(g)}"><span>${h(genreLabel(g))}</span>
          <button type="button" class="chip-x" aria-label="Remove ${h(genreLabel(g))}">×</button></li>`).join('')}
      </ul>
      <select class="genre-add" aria-label="Add a genre"><option value="">Add a genre…</option>${groups}</select>
    </div>`;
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

export function profileForm({ user, topArtists, values, errors = [], favName }) {
  const v = values;
  const year = new Date().getFullYear();
  const birthYears = [];
  for (let y = year - config.minAge; y >= year - 100; y--) birthYears.push([y, y]);
  const sinceYears = [];
  for (let y = year; y >= SPOTIFY_LAUNCH_YEAR; y--) sinceYears.push([y, y]);
  const ages = [];
  for (let a = config.minAge; a <= 100; a++) ages.push([a, a]);

  const spotifyCountry = user.spotify_country_verified
    ? `<label>Country of your Spotify account
        <span class="fixed">${h(COUNTRY_NAME[user.spotify_country] || user.spotify_country)}</span>
        <small>From your Spotify account.</small>
      </label>`
    : `<label>Country of your Spotify account
        <select name="spotify_country" required>${options(COUNTRIES, v.spotify_country, 'Choose…')}</select>
        <small>Spotify → Account → Country. Can be different from where you live.</small>
      </label>`;

  return `
  <section class="card">
    <h1>${user.complete ? 'Your profiles' : 'Tell us about you'}</h1>
    <p class="muted">Signed in as <strong>@${h(user.spotify_id)}</strong>.
      Fill in both profiles: we search for <strong>someone like you</strong> and for <strong>the twin you describe</strong> at the same time.</p>
    ${errors.length ? `<div class="errors" role="alert"><ul>${errors.map((e) => `<li>${h(e)}</li>`).join('')}</ul></div>` : ''}
    <form method="post" action="/profile">
      <fieldset class="profile-block">
        <legend>1 · About you <span class="muted">(used for "someone like me")</span></legend>
        <div class="form">
          <label>Closest big city to where you live now
            <input name="city" list="cities" required maxlength="80" value="${h(v.city)}" placeholder="e.g. Copenhagen">
            <datalist id="cities">${CITIES.map((c) => `<option value="${h(c)}">`).join('')}</datalist>
          </label>
          <label>Country you live in now
            <select name="country" required>${options(COUNTRIES, v.country, 'Choose…')}</select>
          </label>
          ${spotifyCountry}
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
            <small>Add at least 3, the more the better (up to 50). Your matches always share at least one of them.</small>
            ${myArtists(topArtists)}
          </div>
          <div class="full">
            <span class="label">Your top genres <span class="muted">(optional, up to ${MAX_GENRES})</span></span>
            <small>Take them from your <strong>Spotify Wrapped 2026</strong>: open Wrapped in the Spotify app and pick the top genres it shows you.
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

      <fieldset class="profile-block twin" id="twin">
        <legend>2 · Your twin <span class="muted">(used for "someone I describe")</span></legend>
        <p class="muted">Describe the person you'd love to find. Your twin always shares at least one artist with you, or loves the artist you pick here.</p>
        <div class="form">
          <label>Country of their Spotify account
            <select name="twin_country" required>${options(COUNTRIES, v.twin_country, 'Choose…')}</select>
            <small>Spotify only knows a country, not a city.</small>
          </label>
          <label>Age
            <span class="range">
              <select name="twin_age_min" aria-label="Youngest age" required>${options(ages, v.twin_age_min, 'From')}</select>
              <span>to</span>
              <select name="twin_age_max" aria-label="Oldest age" required>${options(ages, v.twin_age_max, 'To')}</select>
            </span>
            <small>For safety, only similar ages are matched: the younger someone is, the smaller the age gap.
              Under-18s are only matched with other under-18s.</small>
          </label>
          <label>Star sign
            <select name="twin_zodiac">${options(ZODIAC, v.twin_zodiac, 'Any star sign')}</select>
          </label>
          <label>Usually listens
            <select name="twin_listen_time" required>${options(LISTEN_TIMES, v.twin_listen_time, 'Choose…')}</select>
          </label>
          <label>Using Spotify since
            <select name="twin_since_year">${options(sinceYears, v.twin_since_year, 'Any year')}</select>
          </label>
          <div class="full">
            <span class="label">Artist your twin loves</span>
            ${artistPicker({
              field: 'twin_artist', topArtists, selected: v.twin_artist,
              selectedName: v.twin_artist_name, placeholder: 'Choose an artist…', required: true,
            })}
          </div>
        </div>
      </fieldset>

      <fieldset class="profile-block">
        <legend>Notifications</legend>
        <p class="fixed-line">Your email: <strong>${h(user.email || 'none')}</strong> <span class="muted">(your login, never shown to anyone)</span></p>
        ${user.email && !user.email_verified
          ? `<p class="email-status">Not confirmed yet: check your inbox (and spam) for our link.
              <button class="link" formaction="/profile/resend-email" formnovalidate>Send the link again</button></p>`
          : ''}
        <label class="check"><input type="checkbox" name="notify_email"${v.notify_email ? ' checked' : ''}> Email me when I get a possible match</label>
        <small>At most one short summary a day. You'll always see new matches here on the site too.</small>
      </fieldset>

      ${user.terms_accepted_at ? '' : `
      <label class="check agree"><input type="checkbox" name="agree" required${v.agree ? ' checked' : ''}>
        I'm at least ${config.minAge} years old and I agree to the <a href="/terms" target="_blank">terms</a> and the <a href="/privacy" target="_blank">privacy policy</a>.</label>`}
      <div class="row">
        <button class="btn big">${user.complete ? 'Save and look for twins' : 'Find my music twin'}</button>
      </div>
    </form>
  </section>
  ${user.complete ? `
  <section class="card danger-zone">
    <h2>Delete my account</h2>
    <p>Removes your profile, artists and matches right away. This can't be undone.</p>
    <form method="post" action="/account/delete" data-confirm="Delete your SameTune account for good?">
      <button class="btn danger">Delete my account</button>
    </form>
  </section>` : ''}`;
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
        <small>Only if you want to. They'll be able to open your Spotify profile, so check your Spotify privacy settings first.</small>
      </form>`;
  return `
    <div class="mutual">
      <p class="status ok">It's mutual! 🎉 You both said yes.</p>
      ${theirs}
      ${mine}
    </div>`;
}

const VIEW_LABELS = { both: 'Both', like: 'Someone like me', described: 'Someone I describe' };

export function matches({ list, view, counts, searching = false, reportReasons = [] }) {
  const searchingNote = searching
    ? '<p class="notice">Still looking for twins with your new profile. Refresh in a moment.</p>'
    : '';
  const filter = `
    <nav class="filter" aria-label="Show matches from">
      ${Object.entries(VIEW_LABELS).map(([key, label]) => `
        <a href="/matches?view=${key}"${key === view ? ' class="active" aria-current="page"' : ''}>${label} <span>${counts[key]}</span></a>`).join('')}
    </nav>`;

  if (!list.length) {
    return `
    <h1>Your possible music twins</h1>
    ${filter}
    ${searchingNote}
    <section class="card narrow center">
      <h2>No twins here yet</h2>
      <p>We look again every time someone new joins. New matches show up here (and by email, if you turned that on).</p>
      <p class="muted">Tip: share the site with friends, since every new person raises everyone's chances.</p>
    </section>`;
  }

  return `
  <h1>Your possible music twins</h1>
  ${filter}
  ${searchingNote}
  <div class="matches">
    ${list.map((m, i) => {
      const o = m.other;
      const place = `Lives in ${o.city}, ${COUNTRY_NAME[o.country] || o.country}`;
      const spotify = o.spotify_country && o.spotify_country !== o.country ? ` · Spotify account in ${COUNTRY_NAME[o.spotify_country] || o.spotify_country}` : '';
      // Their username is only shown if THEY chose to share it with you, after a mutual yes
      const revealed = m.mutual && m.theirShare;
      const closest = i === 0 && !m.foundByThem;

      let title;
      if (m.foundByThem) title = 'Someone who might like your taste';
      else if (m.fitsBoth) title = 'Like you, and like the twin you described';
      else if (m.kind === 'like') title = 'A listener just like you';
      else title = 'Fits the twin you described';

      let actions;
      if (m.mutual) actions = mutualPanel(m);
      else if (m.mine === 1) actions = '<p class="status">You said yes. Waiting for them.</p>';
      else actions = `
        <form method="post" action="/matches/${m.id}/respond" class="row">
          <button class="btn" name="answer" value="yes">I'd like to connect</button>
          <button class="btn ghost" name="answer" value="no">Not interested</button>
        </form>`;

      return `
      <article class="match${m.isNew ? ' new' : ''}${closest ? ' closest' : ''}" id="match-${m.id}">
        <div class="score" style="--p:${m.score}" title="${m.kind === 'like' ? 'How much they are like you' : 'How well they fit the twin you described'}"><span>${m.score}%</span></div>
        <div class="body">
          <div class="pills">
            ${closest ? '<span class="pill closest-pill">Your closest twin</span>' : ''}
            ${m.isNew ? '<span class="pill">New</span>' : ''}
            ${m.foundByThem ? '<span class="pill soft">They\'re looking for someone like you</span>'
              : m.fitsBoth ? '<span class="pill soft">Fits both searches</span>'
              : `<span class="pill soft">${m.kind === 'like' ? 'Someone like me' : 'Someone I describe'}</span>`}
          </div>
          ${revealed
            ? `<h2>${h(o.display_name)} <a href="${h(o.profile_url)}" target="_blank" rel="noopener">@${h(o.spotify_id)} ↗</a></h2>`
            : `<h2>${m.mutual ? 'Your music twin' : title}</h2>`}
          <p class="muted">${h(place + spotify)} · ${ageOf(o.birth_year)} years old</p>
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
              <small>Blocking is permanent and they aren't told. Reports go to the people running this site.</small>
            </form>
          </details>
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

export function devLogin(users) {
  return `
  <section class="card">
    <h1>Dev mode: log in as a test user</h1>
    <p class="muted">Only available when DEV_FAKE_LOGIN=1. Run <code>npm run seed</code> to create fake users.</p>
    <form method="post" action="/dev/new"><button class="btn">Create a brand new test user</button></form>
    <ul class="dev-users">
      ${users.map((u) => `<li><form method="post" action="/dev/login/${u.id}"><button class="link">${u.spotify_id ? `@${h(u.spotify_id)}` : h(u.email || `account ${u.id}`)}</button></form>
        <span class="muted">${h(u.city || 'no profile yet')} · ${u.match_count} matches</span></li>`).join('')}
    </ul>
  </section>`;
}
