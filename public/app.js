// Page helpers: "are you sure?" dialogs, the playlist step and live artist search.

// <form data-confirm="Question?"> asks before submitting
document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  });
});

// <button data-copy="#element"> copies that element's text
document.querySelectorAll('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const text = document.querySelector(btn.dataset.copy)?.textContent.trim() || '';
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied ✓';
    } catch {
      // No clipboard access (e.g. plain http): select the text so it can be copied by hand
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(btn.dataset.copy));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
  });
});

// The playlist step: pasting a link checks it right away, no extra click needed
document.querySelectorAll('.paste-form input[name=link]').forEach((input) => {
  input.addEventListener('paste', () => {
    setTimeout(() => { if (/spotify/i.test(input.value)) input.form.requestSubmit(); }, 0);
  });
});

// Enter in a search box shouldn't submit the whole profile form
document.querySelectorAll('.artist-q, .genre-q').forEach((input) => {
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
});

// Live search under `input`: asks `url` while typing and shows the results as buttons in `results`.
// label(item) is the button text; onPick(item) runs when one is clicked.
function liveSearch(input, results, { url, label, empty, onPick }) {
  let timer;
  let lastQuery = '';
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      lastQuery = q;
      if (q.length < 2) { results.replaceChildren(); return; }
      try {
        const res = await fetch(url + encodeURIComponent(q));
        const items = res.ok ? await res.json() : [];
        if (q !== lastQuery) return; // a newer search is running
        if (!items.length) {
          const li = document.createElement('li');
          li.className = 'muted';
          li.textContent = empty;
          results.replaceChildren(li);
          return;
        }
        results.replaceChildren(...items.map((item) => {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = label(item);
          btn.addEventListener('click', () => {
            onPick(item);
            results.replaceChildren();
            input.value = '';
            input.focus();
          });
          li.append(btn);
          return li;
        }));
      } catch {
        results.replaceChildren();
      }
    }, 250);
  });
}

const artistSearch = (input, results, onPick) =>
  liveSearch(input, results, { url: '/api/artists?q=', label: (a) => a.name, empty: 'No artists found', onPick });

// A chip with a hidden form field and a × button
function makeChip(field, value, text) {
  const li = document.createElement('li');
  const hidden = Object.assign(document.createElement('input'), { type: 'hidden', name: field, value });
  const name = Object.assign(document.createElement('span'), { textContent: text });
  const x = Object.assign(document.createElement('button'), { type: 'button', className: 'chip-x', textContent: '×' });
  x.setAttribute('aria-label', 'Remove ' + text);
  li.append(hidden, name, ' ', x);
  return li;
}

// Adds an artist as a choice to a <select> (if it isn't there yet)
function addOption(select, a) {
  if (![...select.options].some((o) => o.value === a.id)) select.add(new Option(a.name, a.id), 1);
}

// Each .artist-picker: a <select> of the person's artists + a search box that adds results to the select
const pickers = [...document.querySelectorAll('.artist-picker')].map((picker) => {
  const select = picker.querySelector('select');
  const nameField = picker.querySelector('input[type=hidden]');
  const syncName = () => {
    const opt = select.selectedOptions[0];
    nameField.value = opt && opt.value ? opt.textContent : '';
  };
  select.addEventListener('change', syncName);
  syncName();
  artistSearch(picker.querySelector('.artist-q'), picker.querySelector('.results'), (a) => {
    addOption(select, a);
    select.value = a.id;
    syncName();
  });
  return select;
});

// Set by the pickers below, used by "Fill this in from Spotify Wrapped"
const fill = { addArtist: null, addGenre: null };

// "Artists you listen to most": chips with ×, and a search that adds chips.
// Every added artist also becomes a choice for "Favourite artist" and "Artist both of you listen to".
document.querySelectorAll('.my-artists').forEach((box) => {
  const chips = box.querySelector('.chips');
  const MAX = 50;

  chips.addEventListener('click', (event) => {
    const x = event.target.closest('.chip-x');
    if (x) x.closest('li').remove();
  });

  const add = (a) => {
    const ids = [...chips.querySelectorAll('input[name=artist]')].map((i) => i.value);
    if (ids.includes(a.id) || ids.length >= MAX) return;
    chips.append(makeChip('artist', a.id, a.name));
    [...pickers, ...document.querySelectorAll('select.own-artists')].forEach((select) => addOption(select, a));
  };
  fill.addArtist = add;
  artistSearch(box.querySelector('.artist-q'), box.querySelector('.results'), add);
});

// Top genres (yours, and your soulmate's): search Spotify's genre names and add up to data-max as chips
document.querySelectorAll('.genre-picker').forEach((box) => {
  const chips = box.querySelector('.chips');
  const input = box.querySelector('.genre-q');
  const max = Number(box.dataset.max) || 5;
  const field = box.dataset.name || 'genre';
  const chosen = () => [...chips.querySelectorAll(`input[name="${field}"]`)].map((i) => i.value);
  const update = () => {
    const full = chosen().length >= max;
    input.disabled = full;
    input.placeholder = full ? `That's ${max}: remove one to change` : 'Search for a genre, e.g. indie pop…';
  };

  chips.addEventListener('click', (event) => {
    const x = event.target.closest('.chip-x');
    if (!x) return;
    x.closest('li').remove();
    update();
  });

  liveSearch(input, box.querySelector('.results'), {
    url: '/api/genres?q=',
    label: (g) => g,
    empty: 'No Spotify genre with that name',
    onPick: (g) => {
      if (chosen().includes(g) || chosen().length >= max) return;
      chips.append(makeChip(field, g, g));
      update();
    },
  });
  // The Wrapped screenshot fills in your top genre
  if (field === 'genre') {
    fill.addGenre = (g) => {
      if (chosen().includes(g) || chosen().length >= max) return;
      chips.append(makeChip(field, g, g));
      update();
    };
  }
  update();
});

// City fields: suggestions while typing ("Copenhagen, Denmark"); the country comes with the city
document.querySelectorAll('input.city-q').forEach((input) => {
  const list = document.getElementById(input.getAttribute('list'));
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2 || q.includes(',')) return; // a suggestion was picked
      try {
        const res = await fetch('/api/cities?q=' + encodeURIComponent(q));
        const cities = res.ok ? await res.json() : [];
        list.replaceChildren(...cities.map((c) => Object.assign(document.createElement('option'), { value: c.label })));
      } catch {
        // keep the old suggestions
      }
    }, 200);
  });
});

// ---------- "Fill this in from Spotify Wrapped" (profile page) ----------
// The screenshots are read in the browser by /wrapped.js. Found names are then looked up like a search
// (artists on Spotify, genres and cities in our lists), so only real entries end up in the form.

const getJson = async (url) => {
  try {
    const res = await fetch(url);
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
};

// How alike two names are, 0..1 (1 = the same after ignoring case, accents and symbols). Letters that
// text recognition often mixes up ("5" and "S", "0" and "O", "l" and "1"...) count as only a small difference.
const OCR_MIXUPS = new Set(['0o', '1l', '1i', 'il', '5s', '5b', '6b', '8b', '2z', 'ce', 'oq', 'uv', 'nh', 'rt', 'ao', 'ae', 'eo']);
function likeness(a, b) {
  const p = (s) => s.toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss')
    .replace(/[đð]/g, 'd').replace(/ł/g, 'l').replace(/\$/g, 's')
    .normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\p{L}\p{N}]/gu, '');
  const x = p(a);
  const y = p(b);
  if (!x || !y) return 0;
  const cost = (c1, c2) => (c1 === c2 ? 0 : OCR_MIXUPS.has(c1 < c2 ? c1 + c2 : c2 + c1) ? 0.3 : 1);
  const d = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const keep = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + cost(x[i - 1], y[j - 1]));
      prev = keep;
    }
  }
  return 1 - d[y.length] / Math.max(x.length, y.length);
}

// Finds a name read from a screenshot on Spotify. If the first search doesn't give a close match (a letter
// may have been misread), it also searches for the start of the name and for its first word.
async function findArtist(name) {
  const tries = [name];
  const words = name.split(/\s+/);
  if (name.length >= 5) tries.push(name.slice(0, -Math.min(2, Math.floor(name.length / 4))));
  if (words.length > 1 && words[0].length >= 3) tries.push(words[0]);
  let best = null;
  const seen = new Set();
  for (const q of tries) {
    if (seen.has(q.toLowerCase())) continue;
    seen.add(q.toLowerCase());
    const results = await getJson('/api/artists?q=' + encodeURIComponent(q));
    for (const a of results) {
      const score = likeness(name, a.name);
      if (!best || score > best.score) best = { a, score }; // ties: Spotify's order (most popular first)
    }
    if (best && best.score >= 0.85) break;
  }
  return best && best.score >= 0.6 ? best.a : null;
}

const setSelect = (name, value) => {
  const select = document.querySelector(`select[name="${name}"]`);
  if (!select || value === null || value === undefined) return false;
  if (![...select.options].some((o) => o.value === String(value))) return false;
  select.value = String(value);
  select.dispatchEvent(new Event('change'));
  return true;
};

async function fillOverview({ artists, genre }) {
  const found = [];
  const missed = [];
  for (const name of artists) {
    const artist = await findArtist(name);
    if (artist) {
      fill.addArtist?.(artist);
      found.push(artist.name);
    } else {
      missed.push(name);
    }
  }
  // Favourite artist: their number 1, unless one is chosen already
  const fav = document.querySelector('select[name="fav_artist"]');
  if (fav && !fav.value && found.length) {
    const opt = [...fav.options].find((o) => o.textContent === found[0]);
    if (opt) { fav.value = opt.value; fav.dispatchEvent(new Event('change')); }
  }
  let genreFound = null;
  if (genre) {
    const genres = await getJson('/api/genres?q=' + encodeURIComponent(genre.toLowerCase()));
    genreFound = genres.find((g) => g === genre.toLowerCase()) || genres.find((g) => likeness(g, genre) >= 0.8) || null;
    if (genreFound) fill.addGenre?.(genreFound);
  }
  const parts = [];
  if (found.length) parts.push(`Added ${found.length} artist${found.length === 1 ? '' : 's'}: ${found.join(', ')}.`);
  if (genreFound) parts.push(`Top genre: ${genreFound}.`);
  if (missed.length) parts.push(`Couldn't find ${missed.join(', ')}: please search for ${missed.length === 1 ? 'it' : 'them'} below.`);
  // Top genres are needed for matching, so say so when the screenshot didn't give us one
  if (!genreFound && !document.querySelector('input[name="genre"]')) {
    parts.push(genre ? `Couldn't find the genre "${genre}": please add your top genres below.` : 'No top genre on the screenshot: please add your top genres below.');
  }
  return parts.join(' ');
}

async function fillTwin(t) {
  const done = [];
  if (t.city) {
    const cities = await getJson('/api/cities?q=' + encodeURIComponent(t.city));
    const input = document.querySelector('input[name="twin_city"]');
    if (cities[0] && input) { input.value = cities[0].label; done.push(cities[0].label); }
  }
  if (t.age) {
    // A range around their Audio Twin's age; the server still applies the safety rules for ages
    const min = Math.max(t.age - 3, 13);
    const ok = setSelect('twin_age_min', min) || setSelect('twin_age_min', t.age);
    setSelect('twin_age_max', t.age + 3);
    if (ok) done.push(`age ${min}–${t.age + 3}`);
  }
  if (setSelect('twin_zodiac', t.zodiac)) done.push(document.querySelector('select[name="twin_zodiac"]').selectedOptions[0].textContent);
  if (setSelect('twin_listen_time', t.listenTime)) done.push(document.querySelector('select[name="twin_listen_time"]').selectedOptions[0].textContent.toLowerCase());
  if (setSelect('twin_since_year', t.sinceYear)) done.push(`on Spotify since ${t.sinceYear}`);
  return done.length ? `Your soulmate: ${done.join(', ')}.` : '';
}

document.querySelectorAll('[data-wrapped]').forEach((box) => {
  box.hidden = false;
  const input = box.querySelector('input[type=file]');
  const status = box.querySelector('.wrapped-status');
  const say = (text, busy = false) => {
    status.textContent = text;
    box.classList.toggle('busy', busy);
  };
  let reader = null;
  const loadReader = () => {
    reader ||= new Promise((resolve, reject) => {
      const el = Object.assign(document.createElement('script'), { src: '/wrapped.js' });
      el.onload = () => resolve(window.SameTuneWrapped);
      el.onerror = () => { reader = null; reject(new Error('wrapped.js')); };
      document.head.append(el);
    });
    return reader;
  };

  input.addEventListener('change', async () => {
    const files = [...input.files].slice(0, 4);
    if (!files.length) return;
    const messages = [];
    try {
      const w = await loadReader();
      for (const [i, file] of files.entries()) {
        say(`Reading screenshot ${i + 1} of ${files.length}…`, true);
        const { kind, overview, twin } = await w.read(file);
        if (kind === 'overview' && overview.artists.length) messages.push(await fillOverview(overview));
        else if (kind === 'twin') messages.push(await fillTwin(twin));
        else messages.push(`Couldn't read screenshot ${i + 1}: please use the original screenshot of your Wrapped summary or Audio Twin.`);
      }
      say(messages.filter(Boolean).join(' ') + ' Please check the form.');
    } catch (err) {
      console.error(err);
      say('Sorry, that didn\'t work on this device. Please fill in the form by hand.');
    }
    input.value = ''; // the same picture can be picked again
  });
});

// The * bubbles sit inside labels: tapping one shows its explanation instead of opening the field next to it
document.addEventListener('click', (event) => {
  if (event.target.closest('.req')) event.preventDefault();
});
