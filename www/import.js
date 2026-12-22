/* Import : lire un PDF, un Word, un texte ou une photo, puis y repérer les citations entre guillemets. */
(function (root) {
  const url = p => new URL(p, document.baseURI).href;
  const loadScript = src => new Promise((ok, ko) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return ok();
    const s = document.createElement('script'); s.src = url(src); s.dataset.src = src;
    s.onload = ok; s.onerror = () => { s.remove(); ko(new Error('Module indisponible : connecte-toi une première fois à internet.')); };
    document.head.append(s);
  });
  let worker = null;
  async function ocr(img, progress) {
    await loadScript('vendor/tess/tesseract.min.js');
    if (!worker) {
      progress('Préparation de la lecture des photos (environ 5 Mo la première fois)…');
      worker = await root.Tesseract.createWorker('fra', 1, {
        workerPath: url('vendor/tess/worker.min.js'), corePath: url('vendor/tess/'), langPath: url('vendor/tess').replace(/\/$/, ''), workerBlobURL: false,
      });
    }
    return (await worker.recognize(img)).data.text;
  }
  async function readPdf(file, progress) {
    const lib = await import(url('vendor/pdf/pdf.min.mjs'));
    lib.GlobalWorkerOptions.workerSrc = url('vendor/pdf/pdf.worker.min.mjs');
    const pdf = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    const pages = [];
    let scanned = 0, unread = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      progress(`Lecture de la page ${i} sur ${pdf.numPages}…`);
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      let txt = '';
      for (const it of tc.items) txt += it.str + (it.hasEOL ? '\n' : '');
      const ops = await page.getOperatorList();
      const pics = ops.fnArray.some(f => f === lib.OPS.paintImageXObject || f === lib.OPS.paintInlineImageXObject);
      if (pics || txt.trim().length < 40) {
        scanned++;
        progress(`Page ${i} sur ${pdf.numPages} : lecture des images (quelques secondes par page)…`);
        const v0 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(3, 1900 / v0.width) });
        const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        let o = '';
        try { o = await ocr(cv, progress); } catch (e) { unread++; }
        if (o.trim().length > txt.trim().length * 0.8) txt = o;
      }
      pages.push(txt);
    }
    return { text: pages.join('\n'), scanned: scanned - unread, unread };
  }
  async function readFile(file, progress) {
    const n = file.name.toLowerCase();
    if (n.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(file, progress);
    if (n.endsWith('.docx')) {
      await loadScript('vendor/mammoth.browser.min.js');
      return { text: (await root.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value, scanned: 0 };
    }
    if (file.type.startsWith('image/')) { progress('Lecture de la photo…'); return { text: await ocr(file, progress), scanned: 1 }; }
    if (n.endsWith('.txt') || n.endsWith('.md') || file.type.startsWith('text/')) return { text: await file.text(), scanned: 0 };
    throw new Error('Format non pris en charge : choisis un PDF, un Word (.docx), un texte ou une photo.');
  }

  const WORKS = [
    [/\bL[’']?Ion\b|\bIon\b|\bIO\b/g, 'Platon', 'Ion'],
    [/R[ée]publique|\bLR\b/g, 'Platon', 'La République, livre X'],
    [/L[’']\s?(Œ|Oe|OE)uvre\b(?! d)|\bLO\b/g, 'Émile Zola', 'L’Œuvre'],
    [/Un lieu [àa] soi|\bLS\b/g, 'Virginia Woolf', 'Un lieu à soi'],
  ];
  const AUTHORS = ['Platon', 'Aristote', 'Kant', 'Hegel', 'Nietzsche', 'Freud', 'Baudelaire', 'Rimbaud', 'Hugo', 'Zola', 'Woolf', 'Flaubert', 'Proust', 'Camus', 'Sartre',
    'Malraux', 'Valéry', 'Boileau', 'Montaigne', 'Pascal', 'Descartes', 'Rousseau', 'Diderot', 'Voltaire', 'Bergson', 'Arendt', 'Wilde', 'Klee', 'Picasso', 'Matisse', 'Aragon',
    'Breton', 'Mallarmé', 'Verlaine', 'Balzac', 'Stendhal', 'Dostoïevski', 'Eliot', 'Orwell', 'Newton', 'Lavoisier', 'Edison', 'Ovide', 'Horace', 'Racine', 'Corneille', 'Molière',
    'La Fontaine', 'La Bruyère', 'Cocteau', 'Gide', 'Apollinaire', 'Rilke', 'Kundera', 'Schopenhauer', 'Alain', 'Kandinsky', 'Delacroix', 'Rodin', 'Vinci', 'Goethe', 'Borges', 'Spinoza', 'Plotin'];
  const FULL = { Zola: 'Émile Zola', Woolf: 'Virginia Woolf', Kant: 'Emmanuel Kant', Hugo: 'Victor Hugo', Baudelaire: 'Charles Baudelaire', Rimbaud: 'Arthur Rimbaud', Nietzsche: 'Friedrich Nietzsche',
    Freud: 'Sigmund Freud', Flaubert: 'Gustave Flaubert', Proust: 'Marcel Proust', Camus: 'Albert Camus', Sartre: 'Jean-Paul Sartre', Malraux: 'André Malraux', 'Valéry': 'Paul Valéry', Boileau: 'Nicolas Boileau',
    Rousseau: 'Jean-Jacques Rousseau', Bergson: 'Henri Bergson', Arendt: 'Hannah Arendt', Wilde: 'Oscar Wilde', Klee: 'Paul Klee', Picasso: 'Pablo Picasso', Matisse: 'Henri Matisse', Aragon: 'Louis Aragon' };
  const HINTS = {
    insp: /g[ée]nie|inspir|muse|\bdon\b|divin|dieu|incandesc|imagin/i, trav: /travail|m[ée]tier|r[èe]gle|technique|apprend|[ée]cole|savoir-faire|procéd/i,
    imit: /imit|v[ée]rit|r[ée]el|apparence|copi|simulacre|illusion|nature/i, orig: /original|nouveau|neuf|r[ée]volution|casse|romp|invent/i,
    sinc: /sinc|vision|int[èe]gr|personnel|temp[ée]rament/i, cond: /argent|rente|femme|homme|soci|libert[ée] mat/i,
    publ: /public|foule|jug|go[ûu]t|spectateur|critique|opinion/i, folie: /folie|fou\b|impuissan|[ée]chec|souffr|chaos|douleur|finir/i,
    sens: /beaut|monde|r[ée]sist|mort|destin|sauver|engag/i, soi: /soi-m[êe]me|\bmoi\b|vivre|devien|libert/i };
  const lastIn = (re, s) => { let i = -1, x; re.lastIndex = 0; while ((x = re.exec(s))) i = x.index; return i; };

  function guess(before, after) {
    const g = { author: '', work: '', ref: '' };
    const paren = (after.match(/^[\s.»,;:]*\(([^)]{1,60})\)/) || [])[1] || '';
    const page = (after.match(/^[^\n]{0,45}?\bp(?:age)?\.?\s?(\d{1,4})/) || after.match(/^\s*\(?p\.\s?(\d{1,4})/) || after.match(/^[\s.»]*\([^)]*?(\d{2,4})\)/) || [])[1];
    if (page) g.ref = 'p. ' + page;
    let top = -1;
    for (const [re, a, w] of WORKS) {
      re.lastIndex = 0;
      if (paren && re.test(paren)) return Object.assign(g, { author: a, work: w });
      const i = lastIn(re, before);
      if (i > top) { top = i; g.author = a; g.work = w; }
    }
    for (const a of AUTHORS) {
      const i = lastIn(new RegExp('\\b' + a.replace('é', '[ée]') + '(?![a-zà-ÿ])', 'g'), before);
      if (i > top) {
        const full = FULL[a] || a;
        // l'œuvre au programme citée juste avant garde la main si c'est le même auteur
        if (g.author !== full) g.work = '';
        top = i; g.author = full;
      }
    }
    // « Auteur dans Titre : » juste avant la citation : ce titre l'emporte
    const tail = before.slice(-110), d = tail.match(/.*\bdans (?:sa |son )?([^:«».]{3,80}?)\s*:\s*$/i) || tail.match(/.*, ([^:«».]{3,80}?)\s*:\s*$/);
    if (d && g.author) {
      const w = d[1].replace(/\(.*$/, '').trim();
      const known = WORKS.find(x => { x[0].lastIndex = 0; return x[1] === g.author && x[0].test(w); });
      g.work = known ? known[2] : w[0].toUpperCase() + w.slice(1);
    }
    if (g.author === 'Virginia Woolf' && !g.work) g.work = 'Un lieu à soi';
    return g;
  }
  const themes = s => Object.keys(HINTS).filter(k => HINTS[k].test(s)).slice(0, 2);
  function clean(s) {
    return s.replace(/-\n\s*/g, m => (m ? '-' : '')).replace(/\s+/g, ' ').replace(/^[\s:,;]+|[\s,;:]+$/g, '').trim();
  }
  function extract(text) {
    const t = text.replace(/\r/g, '').replace(/^\s*(page\s*)?\d{1,3}(\.\d)?\s*$/gim, '').replace(/<<|“|„/g, '«').replace(/>>|”/g, '»');
    const out = [], re = /«([^«»]{8,700})»/g;
    let x;
    while ((x = re.exec(t))) {
      const q = clean(x[1]);
      if (q.split(/\s+/).length < 3) continue;
      const before = t.slice(Math.max(0, x.index - 450), x.index).replace(/\s+/g, ' ');
      const after = t.slice(re.lastIndex, re.lastIndex + 160);
      const g = guess(before, after);
      out.push({ text: q, author: g.author, work: g.work, ref: g.ref, themes: themes(q + ' ' + after.slice(0, 160)) });
    }
    return out;
  }

  /* Recherche en ligne sur Wikiquote et Wikisource : seule la citation est envoyée. */
  async function lookup(text) {
    const ws = text.replace(/\[…\]|\[\.\.\.\]/g, '|').split('|').sort((a, b) => b.length - a.length)[0].trim().split(/\s+/);
    const k = Math.max(0, Math.floor((ws.length - 8) / 2));
    const phrase = ws.slice(k, k + 8).join(' ').replace(/["«»]/g, '').replace(/[.,;:!?]+$/, '');
    const api = (h, p) => fetch(`https://${h}/w/api.php?format=json&origin=*&${new URLSearchParams(p)}`).then(r => { if (!r.ok) throw new Error('réseau'); return r.json(); });
    const strip = s => new DOMParser().parseFromString(s, 'text/html').body.textContent;
    const res = [];
    for (const h of ['fr.wikisource.org', 'fr.wikiquote.org']) {
      const j = await api(h, { action: 'query', list: 'search', srlimit: 4, srsearch: '"' + phrase + '"' });
      for (const s of (j.query && j.query.search) || []) {
        const r = { site: h.includes('quote') ? 'Wikiquote' : 'Wikisource', title: s.title, snippet: strip(s.snippet), link: `https://${h}/wiki/${encodeURIComponent(s.title.replace(/ /g, '_'))}`, author: '', work: '' };
        if (r.site === 'Wikiquote') r.author = s.title;
        else {
          r.work = s.title.split('/')[0].replace(/\s*\([^)]*\)\s*$/, '');
          try {
            const l = await api(h, { action: 'query', prop: 'links', plnamespace: 102, pllimit: 5, titles: s.title, redirects: 1 });
            const pg = Object.values(l.query.pages)[0];
            if (pg.links && pg.links.length === 1) r.author = pg.links[0].title.replace(/^Auteur:/, '');
          } catch (e) { /* l'auteur restera à saisir */ }
        }
        res.push(r);
      }
    }
    return res;
  }
  root.Import = { readFile, extract, lookup, themes };
  if (typeof module !== 'undefined') module.exports = root.Import;
})(typeof window !== 'undefined' ? window : globalThis);
