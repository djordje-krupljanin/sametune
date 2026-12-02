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
document.querySelectorAll('.artist-q').forEach((input) => {
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
});

// Live artist search under `input`, showing buttons in `results`; onPick(artist) when one is clicked
function artistSearch(input, results, onPick) {
  let timer;
  let lastQuery = '';
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      lastQuery = q;
      if (q.length < 2) { results.replaceChildren(); return; }
      try {
        const res = await fetch('/api/artists?q=' + encodeURIComponent(q));
        const artists = res.ok ? await res.json() : [];
        if (q !== lastQuery) return; // a newer search is running
        if (!artists.length) {
          const li = document.createElement('li');
          li.className = 'muted';
          li.textContent = 'No artists found';
          results.replaceChildren(li);
          return;
        }
        results.replaceChildren(...artists.map((a) => {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = a.name;
          btn.addEventListener('click', () => {
            onPick(a);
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

// Each .artist-picker: a <select> of the person's artists + a search box that adds results to the select
const pickers = [...document.querySelectorAll('.artist-picker')].map((picker) => {
  const select = picker.querySelector('select');
  const nameField = picker.querySelector('input[type=hidden]');
  const syncName = () => {
    const opt = select.selectedOptions[0];
    nameField.value = opt && opt.value ? opt.textContent : '';
  };
  const addOption = (a) => {
    let opt = [...select.options].find((o) => o.value === a.id);
    if (!opt) {
      opt = new Option(a.name, a.id);
      select.add(opt, 1);
    }
    return opt;
  };
  select.addEventListener('change', syncName);
  syncName();
  artistSearch(picker.querySelector('.artist-q'), picker.querySelector('.results'), (a) => {
    addOption(a);
    select.value = a.id;
    syncName();
  });
  return { addOption };
});

// "Artists you listen to most": chips with ×, and a search that adds chips.
// Every added artist also becomes a choice for "Favourite artist" and "Artist your twin loves".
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
    const li = document.createElement('li');
    const hidden = Object.assign(document.createElement('input'), { type: 'hidden', name: 'artist', value: a.id });
    const name = Object.assign(document.createElement('span'), { textContent: a.name });
    const x = Object.assign(document.createElement('button'), { type: 'button', className: 'chip-x', textContent: '×' });
    x.setAttribute('aria-label', 'Remove ' + a.name);
    li.append(hidden, name, ' ', x);
    chips.append(li);
    pickers.forEach((p) => p.addOption(a));
  });
});

// "Your top genres": pick from the dropdown to add a chip, × removes it, at most data-max
document.querySelectorAll('.genre-picker').forEach((box) => {
  const chips = box.querySelector('.chips');
  const select = box.querySelector('.genre-add');
  const max = Number(box.dataset.max) || 5;
  const chosen = () => [...chips.querySelectorAll('input[name=genre]')].map((i) => i.value);
  const update = () => {
    const full = chosen().length >= max;
    select.disabled = full;
    select.options[0].textContent = full ? `That's ${max}: remove one to change` : 'Add a genre…';
    for (const opt of select.querySelectorAll('optgroup option')) opt.disabled = chosen().includes(opt.value);
  };

  chips.addEventListener('click', (event) => {
    const x = event.target.closest('.chip-x');
    if (!x) return;
    x.closest('li').remove();
    update();
  });

  select.addEventListener('change', () => {
    const opt = select.selectedOptions[0];
    select.value = '';
    if (!opt || !opt.value || chosen().includes(opt.value) || chosen().length >= max) return;
    const li = document.createElement('li');
    const hidden = Object.assign(document.createElement('input'), { type: 'hidden', name: 'genre', value: opt.value });
    const name = Object.assign(document.createElement('span'), { textContent: opt.textContent });
    const x = Object.assign(document.createElement('button'), { type: 'button', className: 'chip-x', textContent: '×' });
    x.setAttribute('aria-label', 'Remove ' + opt.textContent);
    li.append(hidden, name, ' ', x);
    chips.append(li);
    update();
  });
  update();
});
