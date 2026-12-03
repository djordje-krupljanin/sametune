// Reads Spotify Wrapped screenshots in the browser, so the pictures never leave the device.
// Text recognition: tesseract.js, served from our own server (/vendor/...). Only the found text is used.
//
// Two kinds of screenshot:
//   overview  the summary page: "Top Artists" 1-5 and "Top Genre"
//   twin      "My Audio Twin": city, age, star sign, usual listening time, "using Spotify since"
// The parsers look at where words are on the image (columns, rows), so they mostly don't depend on the
// language. Labels are only matched loosely ("artist", "genre"), in English and German.
(function () {
  'use strict';

  const plain = (s) => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

  // ---------- Text recognition ----------

  let workerPromise = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = () => reject(new Error('Could not load ' + src));
      document.head.append(el);
    });
  }

  async function getWorker() {
    if (!workerPromise) {
      workerPromise = (async () => {
        if (!window.Tesseract) await loadScript('/vendor/tesseract/tesseract.min.js');
        return window.Tesseract.createWorker('eng+deu', 1, {
          workerPath: '/vendor/tesseract/worker.min.js',
          corePath: '/vendor/tesseract-core',
          langPath: '/vendor/tesseract-lang',
          workerBlobURL: false, // our Content-Security-Policy only allows scripts from this site
        });
      })();
      workerPromise.catch(() => { workerPromise = null; });
    }
    return workerPromise;
  }

  // Image file -> { width, lines: [{ text, words: [{ text, bbox: {x0,y0,x1,y1} }] }] }
  async function recognize(file) {
    const worker = await getWorker();
    const { data } = await worker.recognize(file, {}, { blocks: true });
    const lines = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
      .map((l) => ({ text: l.text.trim(), words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })) }))
      .filter((l) => l.words.length);
    const width = Math.max(1, ...lines.flatMap((l) => l.words.map((w) => w.bbox.x1)));
    return { width, lines };
  }

  // ---------- Layout helpers ----------

  const top = (line) => Math.min(...line.words.map((w) => w.bbox.y0));
  const sortLines = (lines) => [...lines].sort((a, b) => top(a) - top(b));
  const wordsIn = (line, x0, x1) => line.words.filter((w) => w.bbox.x0 >= x0 && w.bbox.x0 < x1);
  const join = (words) => words.map((w) => w.text).join(' ').replace(/\s+/g, ' ').trim();

  // Finds the word matching `re` and returns where its label starts: a "Top" right before it belongs to the label
  function findLabel(lines, re) {
    for (let i = 0; i < lines.length; i++) {
      const ws = lines[i].words;
      for (let j = 0; j < ws.length; j++) {
        if (!re.test(ws[j].text)) continue;
        const start = j > 0 && /^top$/i.test(ws[j - 1].text) ? ws[j - 1] : ws[j];
        return { line: i, x0: start.bbox.x0 };
      }
    }
    return null;
  }

  // ---------- The summary page ----------

  function parseOverview({ width, lines: raw }) {
    const lines = sortLines(raw);
    const artistsLabel = findLabel(lines, /artist|kunstler|interpret/i);
    const genreLabel = findLabel(lines, /genre/i);
    const artists = [];
    if (artistsLabel) {
      // The column ends where the next column's label starts (e.g. "Top Songs" on the same row)
      const sameRow = lines[artistsLabel.line].words.filter((w) => w.bbox.x0 > artistsLabel.x0 + 40);
      const songs = sameRow.find((w) => /song|titel|track/i.test(w.text));
      const nextCol = songs ? findLabel([{ words: sameRow }], /song|titel|track/i).x0 : width / 2;
      for (const line of lines.slice(artistsLabel.line + 1)) {
        const text = join(wordsIn(line, artistsLabel.x0 - 30, nextCol - 10));
        const m = /^([1-9lI|]|10)[.)]?\s+(.+)$/.exec(text);
        if (!m) { if (artists.length) break; continue; }
        artists.push(m[2].replace(/[|_]+$/g, '').trim());
        if (artists.length >= 5) break;
      }
    }
    let genre = null;
    if (genreLabel) {
      const parts = [];
      for (const line of lines.slice(genreLabel.line + 1)) {
        const ws = wordsIn(line, genreLabel.x0 - 30, width + 1);
        const text = join(ws);
        if (!text || /spotify|wrapped|\.com/i.test(text)) break;
        parts.push(text);
        if (parts.length >= 3) break;
      }
      genre = parts.join(' ').replace(/[^\p{L}\p{N}&' -]/gu, '').replace(/\s+/g, ' ').trim() || null;
    }
    return { artists, genre };
  }

  // ---------- The Audio Twin page ----------

  const ZODIAC = {
    aries: ['aries', 'widder', 'belier', 'ariete', 'vaduren', 'vadderen'],
    taurus: ['taurus', 'stier', 'taureau', 'tauro', 'toro', 'tyren'],
    gemini: ['gemini', 'zwillinge', 'zwilling', 'gemeaux', 'geminis', 'gemelli', 'tweelingen', 'tvillingarna', 'tvillingerne'],
    cancer: ['cancer', 'krebs', 'cancro', 'kreeft', 'kraftan', 'krebsen'],
    leo: ['leo', 'lowe', 'loewe', 'lion', 'leone', 'leeuw', 'lejonet', 'loven'],
    virgo: ['virgo', 'jungfrau', 'vierge', 'vergine', 'maagd', 'jungfrun', 'jomfruen'],
    libra: ['libra', 'waage', 'balance', 'bilancia', 'weegschaal', 'vagen', 'vaegten'],
    scorpio: ['scorpio', 'skorpion', 'scorpion', 'escorpio', 'scorpione', 'schorpioen', 'skorpionen'],
    sagittarius: ['sagittarius', 'schutze', 'schuetze', 'sagittaire', 'sagitario', 'sagittario', 'boogschutter', 'skytten'],
    capricorn: ['capricorn', 'steinbock', 'capricorne', 'capricornio', 'capricorno', 'steenbok', 'stenbocken', 'stenbukken'],
    aquarius: ['aquarius', 'wassermann', 'verseau', 'acuario', 'acquario', 'waterman', 'vattumannen', 'vandmanden'],
    pisces: ['pisces', 'fische', 'poissons', 'piscis', 'pesci', 'vissen', 'fiskarna', 'fiskene'],
  };
  const ZODIAC_WORD = new Map(Object.entries(ZODIAC).flatMap(([key, words]) => words.map((w) => [w, key])));

  // Spotify's listening times -> SameTune's (morning 5-9, daytime 9-17, evening 17-22, night 22-5)
  const LISTEN_WORD = new Map(Object.entries({
    morning: ['morning', 'early morning', 'morgen', 'morgens', 'fruh', 'matin', 'manana', 'mattina', 'ochtend'],
    daytime: ['afternoon', 'midday', 'daytime', 'nachmittag', 'nachmittags', 'vormittag', 'mittag', 'mittags', 'apres-midi',
      'apres midi', 'tarde', 'mediodia', 'pomeriggio', 'middag'],
    evening: ['evening', 'abend', 'abends', 'soir', 'soiree', 'sera', 'avond'],
    night: ['night', 'late night', 'nacht', 'nachts', 'spat nachts', 'nuit', 'noche', 'notte'],
  }).flatMap(([key, words]) => words.map((w) => [w, key])));

  function parseTwin({ lines: raw }) {
    const lines = sortLines(raw);
    const result = { city: null, age: null, zodiac: null, listenTime: null, sinceYear: null };
    const thisYear = new Date().getFullYear();
    for (const line of lines) {
      const text = line.text.trim();
      // "Bonn, Deutschland": a place with a comma and no digits
      if (!result.city && /^[\p{L} .'’-]{2,},\s*[\p{L} .'’-]{2,}$/u.test(text)) result.city = text.split(',')[0].trim();
      for (const w of line.words) {
        const t = plain(w.text).replace(/[^\p{L}\p{N}-]/gu, '');
        if (!result.zodiac && ZODIAC_WORD.has(t)) result.zodiac = ZODIAC_WORD.get(t);
        const n = /^\d{2,4}$/.test(t) ? Number(t) : NaN;
        if (result.age === null && n >= 13 && n <= 99) result.age = n;
        if (result.sinceYear === null && n >= 2006 && n <= thisYear) result.sinceYear = n;
      }
      if (!result.listenTime) {
        const p = plain(text).replace(/[^\p{L} -]/gu, ' ').replace(/\s+/g, ' ').trim();
        // Longest phrases first, so "late night" wins over "night"
        const hit = [...LISTEN_WORD.keys()].sort((a, b) => b.length - a.length)
          .find((k) => p === k || p.startsWith(k + ' ') || p.endsWith(' ' + k) || p.includes(' ' + k + ' '));
        if (hit) result.listenTime = LISTEN_WORD.get(hit);
      }
    }
    return result;
  }

  window.SameTuneWrapped = { recognize, parseOverview, parseTwin };
}());
