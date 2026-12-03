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

// "Artists you listen to most": chips with ×, and a search that adds chips.
// Every added artist also becomes a choice for "Favourite artist" and "Artist both of you listen to".
document.querySelectorAll('.my-artists').forEach((box) => {
  const chips = box.querySelector('.chips');
  const MAX = 50;

  chips.addEventListener('click', (event) => {
    const x = event.target.closest('.chip-x');
    if (x) x.closest('li').remove();
  });

  artistSearch(box.querySelector('.artist-q'), box.querySelector('.results'), (a) => {
    const ids = [...chips.querySelectorAll('input[name=artist]')].map((i) => i.value);
    if (ids.includes(a.id) || ids.length >= MAX) return;
    chips.append(makeChip('artist', a.id, a.name));
    [...pickers, ...document.querySelectorAll('select.own-artists')].forEach((select) => addOption(select, a));
  });
});

// "Your top genres": search Spotify's genre names and add up to data-max as chips
document.querySelectorAll('.genre-picker').forEach((box) => {
  const chips = box.querySelector('.chips');
  const input = box.querySelector('.genre-q');
  const max = Number(box.dataset.max) || 5;
  const chosen = () => [...chips.querySelectorAll('input[name=genre]')].map((i) => i.value);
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
      chips.append(makeChip('genre', g, g));
      update();
    },
  });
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
