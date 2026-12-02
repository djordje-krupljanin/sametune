// Page helpers: "are you sure?" dialogs and live artist search.

// <form data-confirm="Question?"> asks before submitting
document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  });
});

// Each .artist-picker: a <select> of top artists + a search box that adds results to the select
document.querySelectorAll('.artist-picker').forEach((picker) => {
  const select = picker.querySelector('select');
  const nameField = picker.querySelector('input[type=hidden]');
  const input = picker.querySelector('.artist-q');
  const results = picker.querySelector('.results');

  const syncName = () => {
    const opt = select.selectedOptions[0];
    nameField.value = opt && opt.value ? opt.textContent : '';
  };
  select.addEventListener('change', syncName);
  syncName();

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
            let opt = [...select.options].find((o) => o.value === a.id);
            if (!opt) {
              opt = new Option(a.name, a.id);
              select.add(opt, 1);
            }
            select.value = a.id;
            syncName();
            results.replaceChildren();
            input.value = '';
          });
          li.append(btn);
          return li;
        }));
      } catch {
        results.replaceChildren();
      }
    }, 250);
  });
});
