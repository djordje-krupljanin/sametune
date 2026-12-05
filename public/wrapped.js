// Reads Spotify Wrapped screenshots in the browser, so the pictures never leave the device.
// Text recognition: tesseract.js, served from our own server (/vendor/...). Only the found text is used.
//
// Two kinds of screenshot:
//   overview  the summary page: "Top Artists" 1-5 and "Top Genre"
//   twin      "My Audio Twin": city, age, star sign, usual listening time, "using Spotify since"
// Both cards always have the same layout, so read() first finds the card on the picture (a shared image,
// or a phone screenshot with bars above and below), cuts out the places where the answers are (the five
// artist rows, the genre, the Audio Twin's city, age...), cleans each piece up (removes the grain, makes
// the text black on white) and reads it as one line. This doesn't depend on the language of the labels.
// If that finds too little, the whole picture is read as before (parseOverview / parseTwin) and the two
// results are combined.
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

  // Reads one cleaned-up line (a canvas) -> text
  async function readLine(canvas) {
    const worker = await getWorker();
    await worker.setParameters({ tessedit_pageseg_mode: '7', user_defined_dpi: '300' });
    const { data } = await worker.recognize(canvas);
    return { text: (data.text || '').replace(/\s+/g, ' ').trim(), confidence: data.confidence || 0 };
  }

  // Image file -> { width, lines: [{ text, words: [{ text, bbox: {x0,y0,x1,y1} }] }] }
  async function recognize(file) {
    const worker = await getWorker();
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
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
        if (!re.test(plain(ws[j].text))) continue;
        const start = j > 0 && /^top$/i.test(ws[j - 1].text) ? ws[j - 1] : ws[j];
        return { line: i, x0: start.bbox.x0 };
      }
    }
    return null;
  }

  // ---------- The summary page ----------

  function parseOverview({ width, lines: raw }) {
    const lines = sortLines(raw);
    const artistsLabel = findLabel(lines, /artist|kunstler|interpret/i); // artists, artistas, artistes, artisti...
    const genreLabel = findLabel(lines, /genre|genero|genere|gatun|sjanger/i);
    const artists = [];
    if (artistsLabel) {
      // The column ends where the next column's label starts (e.g. "Top Songs" on the same row)
      const sameRow = lines[artistsLabel.line].words.filter((w) => w.bbox.x0 > artistsLabel.x0 + 40);
      const SONGS = /song|titel|titre|track|cancion|canzon|nummer/i;
      const songs = sameRow.find((w) => SONGS.test(plain(w.text)));
      const nextCol = songs ? findLabel([{ words: sameRow }], SONGS).x0 : width / 2;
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

  // ---------- Reading by layout (read) ----------
  // Positions are fractions of the card (width 1, height 1), measured on Spotify's 1080 x 1920 cards.
  // Every piece is scaled as if the card were 1080 pixels wide, so the text is about the same size each time.

  const CARD_W = 1080;
  const CARD_RATIO = 16 / 9;

  const LAYOUT = {
    artists: [0.04, 0.495, 0.515, 0.735], // "Top Artists" and its five rows
    genre: [0.505, 0.745, 0.98, 0.935], // "Top Genre" and the genre (one or two big lines)
    city: [0.06, 0.33, 0.94, 0.43], // "Is located near:" and "City, Country"
    age: [0.07, 0.445, 0.495, 0.53],
    zodiac: [0.505, 0.445, 0.93, 0.53],
    listen: [0.07, 0.535, 0.495, 0.62],
    since: [0.505, 0.535, 0.93, 0.62],
  };

  async function loadPicture(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file); } catch { /* try an <img> below */ }
    }
    // Older browsers: through a data: URL (our Content-Security-Policy allows data: images, not blob:)
    const url = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  }

  const sizeOf = (pic) => ({ w: pic.naturalWidth || pic.width, h: pic.naturalHeight || pic.height });

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // Where the 9:16 card is on the picture. A shared card is the whole picture; a screenshot has the card
  // somewhere between the phone's bars, which are (almost) black. Returns possible places, best first.
  function findCards(pic) {
    const { w, h } = sizeOf(pic);
    const cardH = w * CARD_RATIO;
    if (Math.abs(h / w - CARD_RATIO) < 0.05) return [{ x: 0, y: 0, w, h }];
    const found = [];
    if (h > cardH) {
      // Rows with picture in them: at least 40% of the pixels aren't black
      const sw = 90;
      const sh = Math.round((h * sw) / w);
      const c = newCanvas(sw, sh);
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(pic, 0, 0, sw, sh);
      const px = ctx.getImageData(0, 0, sw, sh).data;
      const filled = [];
      for (let y = 0; y < sh; y++) {
        let n = 0;
        for (let x = 0; x < sw; x++) {
          const i = (y * sw + x) * 4;
          if (px[i] + px[i + 1] + px[i + 2] > 36) n++;
        }
        filled.push(n / sw > 0.4);
      }
      // The longest stretch of such rows, allowing short dark gaps (dark parts of the artwork)
      const maxGap = Math.round(sw * 0.15);
      let best = null;
      for (let y = 0; y < sh; y++) {
        if (!filled[y]) continue;
        let end = y;
        let gap = 0;
        for (let k = y + 1; k < sh && gap <= maxGap; k++) {
          if (filled[k]) { end = k; gap = 0; } else gap++;
        }
        if (!best || end - y > best.end - best.start) best = { start: y, end };
        y = end;
      }
      if (best) {
        const top = (best.start * h) / sh;
        const bottom = ((best.end + 1) * h) / sh;
        const len = bottom - top;
        if (Math.abs(len - cardH) < cardH * 0.07) found.push({ x: 0, y: top, w, h: len });
        else if (len > cardH) found.push({ x: 0, y: top, w, h: cardH }, { x: 0, y: bottom - cardH, w, h: cardH });
      }
      found.push({ x: 0, y: (h - cardH) / 2, w, h: cardH }); // centred
    } else {
      // Wider than 9:16: the card fills the height and its sides may be cut off
      const cw = h / CARD_RATIO;
      found.push({ x: (w - cw) / 2, y: 0, w: cw, h });
    }
    return found;
  }

  // Cuts a piece out of the card, scaled as if the card were 1080 pixels wide
  function cutOut(pic, card, [fx0, fy0, fx1, fy1]) {
    const scale = CARD_W / card.w;
    const sx = card.x + fx0 * card.w;
    const sy = card.y + fy0 * card.h;
    const sw = (fx1 - fx0) * card.w;
    const sh = (fy1 - fy0) * card.h;
    const c = newCanvas(sw * scale, sh * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(pic, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }

  // The piece's two main colours: the background (most pixels) and the text
  function twoColours(px) {
    const sample = [];
    const step = Math.max(1, Math.floor(px.length / 4 / 6000));
    for (let i = 0; i < px.length; i += 4 * step) sample.push([px[i], px[i + 1], px[i + 2]]);
    // Start: the background is the median colour, the text the average of the 2% most different pixels
    // (text can be only a few percent of the piece, so splitting by brightness would split the grain)
    const median = [0, 1, 2].map((c) => sample.map((p) => p[c]).sort((x, y) => x - y)[sample.length >> 1]);
    const dist = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    const far = [...sample].sort((p, q) => dist(q, median) - dist(p, median)).slice(0, Math.max(1, sample.length * 0.02));
    let a = median;
    let b = [0, 1, 2].map((c) => far.reduce((sum, p) => sum + p[c], 0) / far.length);
    let countA = 0;
    let countB = 0;
    for (let round = 0; round < 8; round++) {
      const sa = [0, 0, 0];
      const sb = [0, 0, 0];
      countA = 0;
      countB = 0;
      for (const p of sample) {
        const da = (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2;
        const db = (p[0] - b[0]) ** 2 + (p[1] - b[1]) ** 2 + (p[2] - b[2]) ** 2;
        const [s, nIsA] = da <= db ? [sa, true] : [sb, false];
        s[0] += p[0]; s[1] += p[1]; s[2] += p[2];
        if (nIsA) countA++; else countB++;
      }
      if (countA) a = sa.map((v) => v / countA);
      if (countB) b = sb.map((v) => v / countB);
    }
    return countA >= countB ? { bg: a, fg: b } : { bg: b, fg: a };
  }

  // Makes the text black on white: each pixel by how close it is to the text colour, smoothed to remove
  // Wrapped's grain, then cut at halfway. Returns the clean canvas and a map of the text pixels.
  function clean(canvas) {
    const { width: w, height: h } = canvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, w, h);
    const px = img.data;
    const { bg, fg } = twoColours(px);
    // 0 = background colour, 1 = text colour (measured along the line from one to the other)
    const axis = [fg[0] - bg[0], fg[1] - bg[1], fg[2] - bg[2]];
    const len2 = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2 || 1;
    let t = new Float32Array(w * h);
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      t[j] = ((px[i] - bg[0]) * axis[0] + (px[i + 1] - bg[1]) * axis[1] + (px[i + 2] - bg[2]) * axis[2]) / len2;
    }
    // Box blur, radius 2, horizontally then vertically
    const blur = (src, horizontal) => {
      const out = new Float32Array(w * h);
      const r = 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sum = 0;
          let n = 0;
          for (let k = -r; k <= r; k++) {
            const xx = horizontal ? x + k : x;
            const yy = horizontal ? y : y + k;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            sum += src[yy * w + xx];
            n++;
          }
          out[y * w + x] = sum / n;
        }
      }
      return out;
    };
    t = blur(blur(t, true), false);
    const ink = new Uint8Array(w * h);
    for (let j = 0; j < ink.length; j++) ink[j] = t[j] > 0.5 ? 1 : 0;
    // Remove specks: groups of text pixels too small to be (part of) a letter
    const seen = new Uint8Array(w * h);
    const stack = [];
    for (let start = 0; start < ink.length; start++) {
      if (!ink[start] || seen[start]) continue;
      const group = [];
      stack.push(start);
      seen[start] = 1;
      while (stack.length) {
        const j = stack.pop();
        group.push(j);
        const x = j % w;
        for (const k of [j - w, j + w, x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1]) {
          if (k >= 0 && k < ink.length && ink[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      if (group.length < 40) for (const j of group) ink[j] = 0;
    }
    // Columns that are "text" almost from top to bottom are an edge of something else, not letters
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let y = 0; y < h; y++) n += ink[y * w + x];
      if (n > h * 0.85) for (let y = 0; y < h; y++) ink[y * w + x] = 0;
    }
    for (let j = 0; j < ink.length; j++) {
      const v = ink[j] ? 0 : 255;
      px[j * 4] = v; px[j * 4 + 1] = v; px[j * 4 + 2] = v; px[j * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { canvas, ink, w, h };
  }

  // Lines of text in a cleaned piece: stretches of rows with text pixels
  function textLines({ ink, w, h }) {
    const lines = [];
    let start = -1;
    let lastInk = -1;
    for (let y = 0; y <= h; y++) {
      let n = 0;
      if (y < h) for (let x = 0; x < w; x++) n += ink[y * w + x];
      const has = n > Math.max(2, w * 0.004);
      if (has) {
        if (start < 0) start = y;
        lastInk = y;
      } else if (start >= 0 && (y - lastInk > 3 || y === h)) {
        if (lastInk - start + 1 >= 12) lines.push({ y0: start, y1: lastInk + 1 });
        start = -1;
      }
    }
    return lines;
  }

  // Groups of text columns in one line (letters close together form one group)
  function groupsIn({ ink, w }, line, maxGap = 14) {
    const groups = [];
    let cur = null;
    for (let x = 0; x < w; x++) {
      let has = false;
      for (let y = line.y0; y < line.y1 && !has; y++) has = ink[y * w + x] === 1;
      if (has) {
        if (cur && x - cur.x1 <= maxGap) cur.x1 = x + 1;
        else { cur = { x0: x, x1: x + 1 }; groups.push(cur); }
      }
    }
    return groups;
  }

  // A row of a top-5 list starts with a narrow rank number and a gap: "1  Haze"
  function rankedRow(piece, line) {
    const g = groupsIn(piece, line);
    if (g.length < 2) return null;
    const numberWidth = g[0].x1 - g[0].x0;
    if (numberWidth > 45 || g[1].x0 - g[0].x1 < 14) return null;
    return { x0: g[1].x0, x1: g[g.length - 1].x1 };
  }

  // One line of a cleaned piece as its own canvas, with a white border (the text reader likes margins)
  function lineCanvas(piece, line, x0 = 0, x1 = piece.w) {
    const pad = 16;
    const lx0 = Math.max(0, x0 - 6);
    const lx1 = Math.min(piece.w, x1 + 6);
    const ly0 = Math.max(0, line.y0 - 6);
    const ly1 = Math.min(piece.h, line.y1 + 6);
    const c = newCanvas(lx1 - lx0 + pad * 2, ly1 - ly0 + pad * 2);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(piece.canvas, lx0, ly0, lx1 - lx0, ly1 - ly0, pad, pad, lx1 - lx0, ly1 - ly0);
    return c;
  }

  const piece = (pic, card, name) => clean(cutOut(pic, card, LAYOUT[name]));

  // Is this the summary card? Looks for at least three ranked rows, without reading any text.
  function looksLikeOverview(pic, card) {
    const p = piece(pic, card, 'artists');
    const rows = textLines(p).filter((l) => rankedRow(p, l));
    return rows.length >= 3 ? p : null;
  }

  const tidy = (s) => s.replace(/^[^\p{L}\p{N}$!(]+|[^\p{L}\p{N}$!?.)]+$/gu, '').replace(/\s+/g, ' ').trim();

  async function readOverviewCard(pic, card, artistsPiece) {
    const artists = [];
    for (const line of textLines(artistsPiece)) {
      const row = rankedRow(artistsPiece, line);
      if (!row) continue;
      let { text } = await readLine(lineCanvas(artistsPiece, line, row.x0, row.x1));
      text = tidy(text.replace(/^([1-9lI|]|10)[.)]?\s+(?=\S{2})/, ''));
      if (text) artists.push(text);
      if (artists.length >= 5) break;
    }
    const g = piece(pic, card, 'genre');
    const lines = textLines(g);
    const tallest = Math.max(0, ...lines.map((l) => l.y1 - l.y0));
    const parts = [];
    for (const line of lines.filter((l) => l.y1 - l.y0 >= tallest * 0.6)) {
      const { text } = await readLine(lineCanvas(g, line));
      if (/spotify|wrapped|\.com/i.test(text)) break;
      if (text) parts.push(text);
    }
    const genre = parts.join(' ').replace(/[^\p{L}\p{N}&' -]/gu, '').replace(/\s+/g, ' ').trim() || null;
    return { artists, genre };
  }

  // The last line of a piece (the answer sits under its label), plus a line above it of the same size
  async function readValue(pic, card, name) {
    const p = piece(pic, card, name);
    const lines = textLines(p);
    if (!lines.length) return '';
    const last = lines[lines.length - 1];
    const take = [last];
    const before = lines[lines.length - 2];
    if (name === 'city' && before && before.y1 - before.y0 >= (last.y1 - last.y0) * 0.75) take.unshift(before);
    const texts = [];
    for (const line of take) texts.push((await readLine(lineCanvas(p, line))).text);
    return texts.join(' ').trim();
  }

  // Closest known word, allowing a letter or two to be misread
  function closest(text, map, min = 0.75) {
    const t = plain(text).replace(/[^\p{L} -]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return null;
    if (map.has(t)) return map.get(t);
    let best = null;
    for (const key of map.keys()) {
      const score = similar(t, key);
      if (score >= min && (!best || score > best.score)) best = { key, score };
    }
    return best ? map.get(best.key) : null;
  }

  function similar(a, b) {
    const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0];
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const keep = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = keep;
      }
    }
    return 1 - d[b.length] / Math.max(a.length, b.length, 1);
  }

  // Digits that were read as letters: "2O15" -> "2015"
  const digits = (s) => s.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8');

  async function readTwinCard(pic, card) {
    const thisYear = new Date().getFullYear();
    const [cityText, ageText, zodiacText, listenText, sinceText] = [
      await readValue(pic, card, 'city'), await readValue(pic, card, 'age'), await readValue(pic, card, 'zodiac'),
      await readValue(pic, card, 'listen'), await readValue(pic, card, 'since')];
    const city = cityText.includes(',') ? tidy(cityText.split(',')[0]) : null;
    const ageMatch = /\b(\d{2})\b/.exec(digits(ageText));
    const age = ageMatch && Number(ageMatch[1]) >= 13 && Number(ageMatch[1]) <= 99 ? Number(ageMatch[1]) : null;
    const yearMatch = /(19|20)\d\d/.exec(digits(sinceText.replace(/\s+/g, ' ')).replace(/(\d) (\d)/g, '$1$2'));
    const sinceYear = yearMatch && Number(yearMatch[0]) >= 2006 && Number(yearMatch[0]) <= thisYear ? Number(yearMatch[0]) : null;
    return {
      city: city && city.length >= 2 && !/\d/.test(city) ? city : null,
      age,
      zodiac: closest(zodiacText, ZODIAC_WORD),
      listenTime: closest(listenText, LISTEN_WORD),
      sinceYear,
    };
  }

  // Image file -> { kind: 'overview' | 'twin' | null, overview: { artists, genre }, twin: {...} }
  async function read(file) {
    const empty = { overview: { artists: [], genre: null }, twin: { city: null, age: null, zodiac: null, listenTime: null, sinceYear: null } };
    let byLayout = null;
    try {
      const pic = await loadPicture(file);
      const cards = findCards(pic);
      for (const card of cards) {
        const artistsPiece = looksLikeOverview(pic, card);
        if (artistsPiece) { byLayout = { kind: 'overview', overview: await readOverviewCard(pic, card, artistsPiece) }; break; }
      }
      if (!byLayout) byLayout = { kind: 'twin', twin: await readTwinCard(pic, cards[0]) };
      pic.close?.();
    } catch (err) {
      console.warn('Reading by layout failed:', err);
    }
    const twinCount = (t) => Object.values(t || {}).filter((v) => v !== null).length;
    const good = byLayout && (byLayout.kind === 'overview'
      ? byLayout.overview.artists.length >= 5 && byLayout.overview.genre
      : twinCount(byLayout.twin) >= 5);
    if (good) return { ...empty, ...byLayout };

    // Not everything found: read the whole picture too, and keep the best of both
    const whole = await recognize(file);
    const overview = parseOverview(whole);
    const twin = parseTwin(whole);
    if (byLayout?.kind === 'overview') {
      const mine = byLayout.overview;
      return {
        ...empty,
        kind: 'overview',
        overview: { artists: mine.artists.length >= overview.artists.length ? mine.artists : overview.artists, genre: mine.genre || overview.genre },
      };
    }
    if (overview.artists.length >= 2) return { ...empty, kind: 'overview', overview };
    const mine = byLayout?.twin || {};
    const merged = Object.fromEntries(Object.keys(twin).map((k) => [k, mine[k] ?? twin[k]]));
    return { ...empty, kind: twinCount(merged) >= 3 ? 'twin' : null, twin: merged };
  }

  window.SameTuneWrapped = { read, recognize, parseOverview, parseTwin };
}());
