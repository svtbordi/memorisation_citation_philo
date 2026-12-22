/* Vérification d'une citation : compare mot à mot la réponse au texte exact.
   Ignorés : majuscules, accents, ponctuation, fautes d'orthographe. « [...] » dans la réponse = passage coupé. */
(function (root) {
  const ELL = '\u0001';
  const HOMO = [['a', 'as'], ['ou'], ['et', 'est', 'es', 'ai', 'ait'], ['ce', 'se'], ['ces', 'ses', 'c', 's'], ['on', 'ont'], ['son', 'sont'],
    ['la'], ['peu', 'peut', 'peux'], ['sa', 'ca'], ['leur', 'leurs'], ['du', 'dus', 'dut'], ['sans', 'sent', 'sens'], ['tout', 'tous'], ['quel', 'quelle', 'quels', 'quelles']];
  const ELIDE = new Set(['d', 'l', 'm', 'n', 's', 't', 'c', 'j', 'qu', 'jusqu', 'lorsqu', 'puisqu']);
  const homo = {};
  HOMO.forEach((g, i) => g.forEach(w => { (homo[w] = homo[w] || []).push(i); }));

  function fold(s) {
    return String(s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function markCuts(s) {
    return String(s)
      .replace(/(entre crochets[, ]*)?\b(trois petits points|points? de suspension)\b([, ]*entre crochets)?/gi, ' ' + ELL + ' ')
      .replace(/[\[(]\s*(\.{2,}|…)\s*[\])]/g, ' ' + ELL + ' ')
      .replace(/\.{3,}|…/g, ' ' + ELL + ' ');
  }
  /* mots : [{ raw, key }] ; les coupes deviennent { cut: true } */
  function words(s, keepCuts) {
    const out = [];
    const re = /\u0001|[\p{L}\p{N}]+/gu;
    let t = markCuts(s), x;
    while ((x = re.exec(t))) {
      if (x[0] === ELL) { if (keepCuts && !(out.length && out[out.length - 1].cut)) out.push({ cut: true }); continue; }
      // « d'une », « d une » (dictée) et « l'art » : l'article ou le pronom élidé est rattaché au mot qui suit
      const k = fold(x[0]), prev = out[out.length - 1];
      if (prev && prev.open) { prev.raw += '’' + x[0]; prev.pre = prev.key; prev.key = k; prev.open = false; }
      else out.push({ raw: x[0], key: k, pre: '', open: ELIDE.has(k) });
    }
    return out;
  }
  function sameWord(a, b, lexicon) {
    const fa = a.pre + a.key, fb = b.pre + b.key;
    if (fa === fb) return 2;
    if (a.pre === b.pre || (a.pre + b.pre).match(/^(cs|sc)$/)) { const e = same(a.key, b.key, lexicon); return a.pre === b.pre ? e : Math.min(e, 1); }
    return 0; // « n'imite » et « imite » ne sont pas le même texte
  }
  function phon(w) {
    let s = w.replace(/ph/g, 'f').replace(/qu|q|ck|k/g, 'c').replace(/y/g, 'i').replace(/eau|au/g, 'o').replace(/ai|ei/g, 'e')
      .replace(/([^aeiou])\1/g, '$1').replace(/h/g, '').replace(/z/g, 's');
    s = s.replace(/(aient|oient)$/, 'e').replace(/(er|es|et|ent|ez)$/, 'e').replace(/([a-z]{2,}?)[estxd]+$/, '$1');
    return s;
  }
  function dist(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 9;
    let pp = null, p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const c = [i];
      for (let j = 1; j <= n; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
      }
      pp = p; p = c;
    }
    return p[n];
  }
  /* 2 = identique, 1 = même mot mal orthographié, 0 = autre mot. lexicon : vrais mots, à ne pas prendre pour des fautes. */
  function same(a, b, lexicon) {
    if (a === b) return 2;
    if (homo[a] && homo[b] && homo[a].some(g => homo[b].includes(g))) return 1;
    const L = Math.max(a.length, b.length), short = Math.min(a.length, b.length);
    if (short >= 3 && phon(a) === phon(b)) return 1;
    if (lexicon && lexicon.has(a)) return 0;
    if (short < 4) return 0;
    return dist(a, b) <= (L >= 8 ? 2 : 1) ? 1 : 0;
  }
  /* Alignement par programmation dynamique. */
  function check(answer, target, lexicon) {
    const A = words(answer, true), B = words(target, false);
    const m = A.length, n = B.length;
    const D = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
    const S = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1)); // 1 match, 2 mot remplacé, 3 en trop, 4 oublié, 5 coupe, 6 coupé
    for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
      if (!i && !j) continue;
      let best = 1e9, s = 0;
      const t = (v, k) => { if (v < best - 1e-9) { best = v; s = k; } };
      if (i && A[i - 1].cut) {
        t(D[i - 1][j], 5);
        if (j) t(D[i][j - 1] + 0.001, 6);
      } else {
        if (i && j) { const e = sameWord(A[i - 1], B[j - 1], lexicon); t(D[i - 1][j - 1] + (e === 2 ? 0 : e === 1 ? 0.05 : 1.5), e ? 1 : 2); }
        if (i) t(D[i - 1][j] + 1, 3);
        if (j) t(D[i][j - 1] + 1, 4);
      }
      D[i][j] = best; S[i][j] = s;
    }
    const given = [], exact = [];
    let i = m, j = n, ok = 0, spell = 0, wrong = 0, missing = 0, cut = 0;
    while (i || j) {
      const s = S[i][j];
      if (s === 1) {
        const diff = A[i - 1].pre + A[i - 1].key !== B[j - 1].pre + B[j - 1].key;
        if (diff) spell++; ok++;
        given.unshift({ w: A[i - 1].raw, s: diff ? 'spell' : 'ok', fix: diff ? B[j - 1].raw : '' }); exact.unshift({ s: 'ok' }); i--; j--;
      } else if (s === 2) { wrong++; given.unshift({ w: A[i - 1].raw, s: 'bad' }); exact.unshift({ s: 'miss' }); i--; j--; }
      else if (s === 3) { wrong++; given.unshift({ w: A[i - 1].raw, s: 'bad' }); i--; }
      else if (s === 4) { missing++; exact.unshift({ s: 'miss' }); j--; }
      else if (s === 5) { given.unshift({ w: '[…]', s: 'cut' }); i--; }
      else { cut++; exact.unshift({ s: 'cut' }); j--; }
    }
    exact.forEach((e, k) => { e.w = B[k].raw; });
    const total = ok + wrong + missing;
    const score = total ? ok / total : 0;
    const enough = ok >= Math.max(Math.min(4, n), Math.ceil(n * 0.3));
    const perfect = !!ok && !wrong && !missing;
    return { score, perfect, valid: perfect && enough, tooCut: perfect && !enough, ok, spell, wrong, missing, cut, n, given, exact };
  }
  /* Meilleure citation du recueil pour une réponse donnée. */
  function best(answer, quotes, lexicon) {
    let r = null;
    for (const q of quotes) {
      const c = check(answer, q.text, lexicon);
      const rank = c.score * Math.min(1, c.ok / 4);
      if (!r || rank > r.rank + 1e-9 || (Math.abs(rank - r.rank) < 1e-9 && c.ok > r.c.ok)) r = { q, c, rank };
    }
    return r;
  }
  root.Verif = { words, check, best, fold, same, phon };
  if (typeof module !== 'undefined') module.exports = root.Verif;
})(typeof window !== 'undefined' ? window : globalThis);
