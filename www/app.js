/* Citations français-philo : répétition espacée (FSRS) et entraînement libre.
   Tout est enregistré sur l'appareil (localStorage). */
const { fsrs, generatorParameters, createEmptyCard, Rating, State } = window.FSRS;
const KEY = 'cit-philo-v1';
const DAY_START = 4; // la journée de révision commence à 4 h
const MASTERED = 21; // jours de stabilité
const PROG = [['Platon', 'Ion'], ['Platon', 'La République, livre X'], ['Émile Zola', 'L’Œuvre'], ['Virginia Woolf', 'Un lieu à soi']];

/* ---------- Données ---------- */
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
const store = Object.assign({ mine: {}, gone: {}, cards: {}, days: {}, set: {}, subj: {}, links: {} }, load());
store.set = Object.assign({ newPerDay: 6, retention: 0.9, exam: '' }, store.set);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { toast('Enregistrement impossible : stockage plein ou bloqué.'); }
}
let base = { themes: {}, quotes: [], subjects: [] }, quotes = [], byId = {}, lexicon = new Set();
/* store.mine contient les citations ajoutées ou modifiées ; elles remplacent celles d'origine. */
function rebuild() {
  byId = {};
  for (const q of base.quotes) if (!store.gone[q.id]) byId[q.id] = q;
  for (const q of Object.values(store.mine)) if (!store.gone[q.id]) byId[q.id] = q;
  quotes = Object.values(byId);
  lexicon = new Set(quotes.flatMap(q => Verif.words(q.text).map(w => w.key)));
}
const active = () => quotes.filter(q => q.status !== 'verif');
const T = k => base.themes[k] || k;

/* ---------- Calendrier ---------- */
const dayStart = (d = new Date()) => { const x = new Date(d - DAY_START * 3600e3); x.setHours(DAY_START, 0, 0, 0); return x; };
const dayKey = d => { const x = dayStart(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const endOfDay = () => { const x = dayStart(); x.setDate(x.getDate() + 1); return x; };
const today = () => (store.days[dayKey()] = store.days[dayKey()] || { n: 0, fresh: 0, ok: 0 });
function daysToExam() {
  if (!store.set.exam) return null;
  const [y, m, d] = store.set.exam.split('-').map(Number);
  return Math.ceil((new Date(y, m - 1, d) - Date.now()) / 864e5);
}
function scheduler() {
  const left = daysToExam();
  return fsrs(generatorParameters({
    request_retention: store.set.retention, enable_fuzz: true, learning_steps: ['10m'], relearning_steps: ['10m'],
    maximum_interval: left && left > 0 ? Math.min(365, Math.max(1, left - 1)) : 365, // toute carte revient avant l'épreuve
  }));
}
function cardOf(id) {
  const s = store.cards[id];
  return s ? Object.assign({}, s, { due: new Date(s.due), last_review: s.last_review ? new Date(s.last_review) : undefined }) : null;
}
function rate(id, r) {
  const old = cardOf(id), t = today();
  if (!old) t.fresh++;
  t.n++; if (r !== Rating.Again) t.ok++;
  const c = scheduler().next(old || createEmptyCard(new Date()), new Date(), r).card;
  store.cards[id] = Object.assign({}, c, { due: c.due.toISOString(), last_review: c.last_review.toISOString() });
  save(); badge();
  return c;
}
function plan() {
  const end = endOfDay(), due = [], fresh = [];
  for (const q of active()) { const c = cardOf(q.id); if (!c) fresh.push(q); else if (c.due < end) due.push([c.due, q]); }
  due.sort((a, b) => a[0] - b[0]);
  // nouvelles citations : on alterne les œuvres, avec une amorce toutes les quatre cartes
  const groups = {};
  for (const q of fresh) (groups[q.type === 'amorce' ? 'z' : q.work] = groups[q.type === 'amorce' ? 'z' : q.work] || []).push(q);
  const seen = Object.keys(store.cards).length;
  const names = Object.keys(groups).sort((a, b) => (a === 'z') - (b === 'z'));
  const mixed = [];
  for (let i = 0; mixed.length < fresh.length; i++) for (const n of names) if (groups[n][i]) mixed.push(groups[n][i]);
  const room = Math.max(0, store.set.newPerDay - today().fresh);
  return { due: due.map(x => x[1]), fresh: mixed.slice(0, room), allFresh: mixed, seen };
}
function streak() {
  let n = 0; const d = new Date();
  if (!(store.days[dayKey(d)] || {}).n) d.setDate(d.getDate() - 1);
  while ((store.days[dayKey(d)] || {}).n) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function badge() { if (navigator.setAppBadge) { const n = plan().due.length; (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } }

/* ---------- Interface ---------- */
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pl = (n, a, b) => `${n} ${n > 1 ? b : a}`;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
let toastTimer;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4200); }
const src = q => `${esc(q.author || 'Auteur à compléter')}, <i>${esc(q.work || 'ouvrage à compléter')}</i>${q.ref ? ', ' + esc(q.ref) : ''}`;
const chips = q => `<p class="chips">${q.themes.map(t => `<span class="chip">${esc(T(t))}</span>`).join('')}</p>`;
let stack = [];
function show(title, html, back = true) {
  stopDictation();
  $('#title').textContent = title; $('#btn-back').hidden = !back; $('#btn-set').hidden = back;
  app.innerHTML = html; window.scrollTo(0, 0);
}
function open(fn) { stack.push(fn); fn(); }
function back() { stack.pop(); (stack[stack.length - 1] || home)(); }
$('#btn-back').onclick = back;
$('#btn-set').onclick = () => open(settings);
const on = (sel, fn) => app.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
function confirmBox(msg, okLabel, fn) {
  const d = document.createElement('div'); d.className = 'modal';
  d.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true"><p>${esc(msg)}</p><div class="modal-actions"><button data-n>Annuler</button><button class="danger" data-y>${esc(okLabel)}</button></div></div>`;
  document.body.append(d); d.querySelector('[data-n]').focus();
  d.querySelector('[data-n]').onclick = () => d.remove();
  d.querySelector('[data-y]').onclick = () => { d.remove(); fn(); };
}

/* ---------- Dictée ---------- */
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopDictation() { if (rec) { const r = rec; rec = null; try { r.stop(); } catch (e) { /* déjà arrêtée */ } } }
const micBtn = id => (Speech ? `<button type="button" data-mic="${id}">Dicter</button>` : '');
function bindMic() {
  on('[data-mic]', b => {
    if (rec) { stopDictation(); return; }
    const area = document.getElementById(b.dataset.mic), start = area.value ? area.value.trimEnd() + (area.value.endsWith('\n') ? '\n' : ' ') : '';
    const r = new Speech(); rec = r; r.lang = 'fr-FR'; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      let s = ''; for (const x of e.results) s += x[0].transcript + ' ';
      area.value = start + s.replace(/\s+/g, ' ').trim(); area.dispatchEvent(new Event('input'));
    };
    r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Dictée indisponible ici. Utilise le micro du clavier de ton téléphone.'); };
    r.onend = () => { if (rec === r) rec = null; b.textContent = 'Dicter'; b.classList.remove('rec'); };
    try { r.start(); b.textContent = 'Arrêter la dictée'; b.classList.add('rec'); } catch (e) { rec = null; toast('Dictée indisponible ici. Utilise le micro du clavier de ton téléphone.'); }
  });
}
const answerBox = (ph, id = 'ans') => `<textarea id="${id}" lang="fr" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${esc(ph)}" aria-label="Ta réponse"></textarea>`;

/* ---------- Correction en couleur ---------- */
const VERD = c => (c.valid ? ['good', c.cut ? 'Exact, avec une coupe signalée' : 'Exact'] : c.tooCut ? ['mid', 'Juste, mais trop coupé pour compter'] : c.score >= 0.8 ? ['mid', 'Presque'] : ['bad', 'À retravailler']);
function colored(c, exactToo = true) {
  const g = c.given.map(x => (x.s === 'spell' ? `<span class="w-spell">${esc(x.w)}</span> <small>(${esc(x.fix)})</small>` : `<span class="w-${x.s}">${esc(x.w)}</span>`)).join(' ');
  const e = c.exact.map(x => `<span class="w-${x.s}">${esc(x.w)}</span>`).join(' ');
  return `${c.given.length ? `<p class="lbl">Ta réponse</p><p class="words">${g}</p>` : ''}
    ${exactToo && !c.valid ? `<p class="lbl">Ce qu’il fallait (souligné en rouge : oublié ou remplacé${c.cut ? ' ; gris : coupé' : ''})</p><p class="words">${e}</p>` : ''}`;
}
const full = q => `<blockquote>« ${esc(q.text)} »</blockquote><p class="src">${src(q)}${q.who ? ' · ' + esc(q.who) : ''}</p>${q.note ? `<p class="note">${esc(q.note)}</p>` : ''}`;

/* ---------- Accueil ---------- */
function home() {
  stack = [];
  const p = plan(), n = p.due.length + p.fresh.length, left = daysToExam(), st = streak(), t = today();
  const doubt = quotes.filter(q => q.status === 'verif').length;
  show('Citations français-philo', `
    <section class="card hero">
      <p class="big">${n ? `${pl(n, 'citation', 'citations')} aujourd’hui` : t.n ? 'C’est fini pour aujourd’hui' : 'Rien à revoir aujourd’hui'}</p>
      <p class="muted">${n ? `${p.due.length} à revoir, ${p.fresh.length} ${p.fresh.length > 1 ? 'nouvelles' : 'nouvelle'}` : p.allFresh.length ? `Il reste ${pl(p.allFresh.length, 'citation', 'citations')} à découvrir.` : ''}${st > 1 ? ` · ${st} jours d’affilée` : ''}${left > 0 ? ` · épreuve dans ${pl(left, 'jour', 'jours')}` : ''}</p>
      <div class="actions">
        ${n ? '<button class="primary" data-go="review">Réviser</button>' : p.allFresh.length ? '<button data-go="more">Découvrir 5 citations de plus</button>' : ''}
      </div>
    </section>
    <h2>Entraînement libre</h2>
    <div class="actions">
      <button data-t="theme">Un thème, tes citations<small>Donne une ou plusieurs citations sur un thème, comme en dissertation</small></button>
      <button data-t="suite">Compléter la suite<small>Le début est donné, écris ou dicte la fin</small></button>
      <button data-t="qsuite">QCM : trouver la suite<small>Échauffement, quatre fins possibles</small></button>
      <button data-t="qauteur">QCM : qui l’a écrit ?<small>Auteur et ouvrage</small></button>
      <button data-t="qtheme">QCM : quel thème ?<small>Rattacher la citation à une idée du programme</small></button>
    </div>
    <h2>Vers la dissertation</h2>
    <div class="actions">
      <button data-go="link">Relier une citation à un sujet<small>Une citation, une phrase d’analyse, trois œuvres à confronter</small></button>
    </div>
    <h2>Mes citations</h2>
    <div class="actions">
      <button class="primary" data-go="add">Ajouter des citations<small>Écrire, dicter, PDF, Word ou photo</small></button>
      <button data-go="lib">Voir les ${quotes.length} citations${doubt ? `<small>${pl(doubt, 'citation à vérifier, exclue', 'citations à vérifier, exclues')} des révisions</small>` : ''}</button>
      <button data-go="prog">Ma progression<small>Où il me manque des citations pour argumenter</small></button>
    </div>`, false);
  on('[data-t]', b => open(() => setup(b.dataset.t)));
  on('[data-go]', b => ({
    review: () => open(() => review(p.due.concat(p.fresh))), more: () => open(() => review(p.allFresh.slice(0, 5))),
    add: () => open(add), link: () => open(linkSetup), lib: () => open(library), prog: () => open(progress),
  }[b.dataset.go])());
}

/* ---------- Révision espacée ---------- */
let sess = null;
function review(list) {
  if (!sess || sess.list !== list) sess = { list, queue: list.slice(), later: [], done: 0, ok: 0 };
  nextReview();
}
function nextReview() {
  const s = sess, now = Date.now();
  const r = s.later.findIndex(x => x.t <= now);
  let id = null;
  if (r >= 0) id = s.later.splice(r, 1)[0].q; else if (s.queue.length) id = s.queue.shift(); else if (s.later.length) id = s.later.shift().q;
  if (!id) return endSession(s.ok, s.done, () => { sess = null; });
  s.cur = id;
  if (!store.cards[id.id] && !s['seen' + id.id]) return discover(id);
  recall(id);
}
const lineTop = () => `<div class="progress-line"><span>Révision du jour</span><span>${pl(sess.queue.length + sess.later.length + 1, 'restante', 'restantes')}</span></div>`;
function discover(q) {
  sess['seen' + q.id] = true;
  show('Réviser', `${lineTop()}<section class="card"><p class="flag" style="color:var(--accent)">Nouvelle citation</p>${chips(q)}${q.idea ? `<p class="idea">${esc(q.idea)}</p>` : ''}${full(q)}</section>
    <button class="primary wide" id="go">Je la retiens, cache-la</button>
    <p class="muted small">Lis-la à voix haute, repère les mots porteurs, puis récite-la.</p>`);
  $('#go').onclick = () => recall(q);
}
function recall(q) {
  let hint = 0;
  show('Réviser', `${lineTop()}<section class="card">${chips(q)}
      <p class="ask">${esc(q.author)}, <i>${esc(q.work)}</i></p>${q.idea ? `<p class="idea">${esc(q.idea)}</p>` : ''}<p class="q" id="hint" hidden></p></section>
    ${answerBox('Écris ou dicte la citation. [...] pour un passage coupé.')}
    <div class="tools">${micBtn('ans')}<button type="button" id="h">Un indice</button></div>
    <button class="primary wide" id="ok">Vérifier</button><button class="link" id="no">Je ne sais plus, montre-la</button>`);
  bindMic();
  $('#h').onclick = () => { hint += 3; const h = $('#hint'); h.hidden = false; h.textContent = '« ' + q.text.split(' ').slice(0, hint).join(' ') + ' …'; };
  $('#ok').onclick = () => { if (!$('#ans').value.trim()) return toast('Écris ta réponse, ou touche « Je ne sais plus ».'); judge(q, Verif.check($('#ans').value, q.text, lexicon), hint); };
  $('#no').onclick = () => judge(q, Verif.check('', q.text, lexicon), hint);
}
function judge(q, c, hint) {
  // une autre citation du recueil, juste elle aussi ?
  let other = null;
  if (c.score < 0.5 && c.given.length) { const b = Verif.best(c.given.map(x => x.w).join(' '), quotes.filter(x => x.id !== q.id), lexicon); if (b && b.c.valid) other = b.q; }
  const auto = c.valid && !hint ? Rating.Good : (c.valid || c.score >= 0.8) && hint < 9 ? Rating.Hard : Rating.Again;
  const [cls, lab] = VERD(c);
  const none = !c.given.length;
  show('Correction', `${lineTop()}<section class="card"><p class="verdict ${none ? 'bad' : cls}">${none ? 'La voici' : lab}</p>
      ${none ? '' : colored(c)}${full(q)}${other ? `<p class="note">Ta réponse est bien une citation du recueil (${src(other)}), mais pas celle qui était demandée.</p>` : ''}</section>
    <p class="muted small">Le choix proposé est entouré. Change-le si la correction s’est trompée.</p>
    <div class="grade">${[[Rating.Again, 'again', 'Raté'], [Rating.Hard, 'hard', 'Presque'], [Rating.Good, 'good', 'Su']].map(([r, k, l]) => `<button class="${k}" data-r="${r}"${r === auto ? ' aria-current="true"' : ''}>${l}<small>${nextLabel(q.id, r)}</small></button>`).join('')}</div>`);
  on('[data-r]', b => {
    const r = +b.dataset.r, c2 = rate(q.id, r); sess.done++;
    if (r !== Rating.Again) sess.ok++;
    if (c2.due - Date.now() < 36e5) sess.later.push({ q, t: +c2.due }); // revient dans la séance
    nextReview();
  });
}
function nextLabel(id, r) {
  const d = scheduler().next(cardOf(id) || createEmptyCard(new Date()), new Date(), r).card.due - Date.now();
  return d < 36e5 ? '10 min' : d < 864e5 * 1.5 ? 'demain' : pl(Math.round(d / 864e5), 'jour', 'jours');
}
function endSession(ok, n, after) {
  if (after) after();
  show('Séance terminée', `<section class="card hero"><p class="big">${ok} sur ${n}</p><p>${!n ? 'Rien à faire.' : ok === n ? 'Tout est juste.' : 'Les citations ratées reviendront vite, c’est le principe.'}</p></section><button class="primary wide" id="h">Accueil</button>`);
  $('#h').onclick = home;
}

/* ---------- Entraînement libre ---------- */
const filt = { type: 'oeuvre', author: '', theme: '' };
const NAMES = { theme: 'Un thème, tes citations', suite: 'Compléter la suite', qsuite: 'QCM : la suite', qauteur: 'QCM : l’auteur', qtheme: 'QCM : le thème' };
const pool = (f = filt) => active().filter(q => (!f.type || q.type === f.type) && (!f.author || q.author === f.author) && (!f.theme || q.themes.includes(f.theme)));
const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
function setup(mode) {
  const authors = [...new Set(active().filter(q => !filt.type || q.type === filt.type).map(q => q.author))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (!authors.includes(filt.author)) filt.author = '';
  const n = pool().length;
  show(NAMES[mode], `<section class="card form">
      <label>Citations<select id="f-type">${opt('oeuvre', 'Les œuvres au programme', filt.type)}${opt('amorce', 'Les amorces d’introduction', filt.type)}${opt('', 'Toutes', filt.type)}</select></label>
      <label>Auteur<select id="f-author">${opt('', 'Tous', filt.author)}${authors.map(a => opt(a, a, filt.author)).join('')}</select></label>
      <label>Thème<select id="f-theme">${opt('', mode === 'theme' ? 'Au hasard' : 'Tous', filt.theme)}${Object.keys(base.themes).map(k => opt(k, T(k), filt.theme)).join('')}</select></label>
      <p class="muted">${pl(n, 'citation correspond', 'citations correspondent')} à ce choix.</p>
      <button class="primary" id="go"${n ? '' : ' disabled'}>Commencer</button></section>
      <p class="muted small">${mode === 'theme' ? 'Une citation exacte compte aussi comme révision.' : 'Cet exercice ne modifie pas le calendrier des révisions : reconnaître ou finir une citation ne prouve pas qu’on saurait la réciter.'}</p>`);
  for (const k of ['type', 'author', 'theme']) $('#f-' + k).onchange = e => { filt[k] = e.target.value; setup(mode); };
  $('#go').onclick = () => open(() => (mode === 'theme' ? byTheme() : drill(mode)));
}

function byTheme() {
  let th = filt.theme;
  if (!th) { const ok = Object.keys(base.themes).filter(k => pool({ ...filt, theme: k }).length); th = ok[Math.random() * ok.length | 0]; }
  const want = pool({ ...filt, theme: th }), found = new Map();
  const head = () => `<section class="card"><p class="muted">Donne une ou plusieurs citations sur ce thème${filt.author ? ', de ' + esc(filt.author) : ''} :</p><p class="ask">${esc(T(th))}</p>
    <p class="muted">${found.size} trouvée${found.size > 1 ? 's' : ''} sur ${want.length}</p></section>`;
  const ask = (feedback = '', keep = '') => {
    show('Un thème', `${head()}${feedback}${answerBox('Une citation par ligne. [...] pour un passage coupé.')}
      <div class="tools">${micBtn('ans')}<button type="button" id="end">Voir les citations</button></div><button class="primary wide" id="ok">Vérifier</button>`);
    $('#ans').value = keep; bindMic();
    $('#ok').onclick = () => {
      const lines = $('#ans').value.split(/\n+/).map(s => s.trim()).filter(Boolean);
      if (!lines.length) return toast('Écris au moins une citation.');
      let out = '', again = [];
      for (const l of lines) {
        const b = Verif.best(l, want, lexicon), g = Verif.best(l, quotes, lexicon);
        const hit = b && b.c.score >= 0.45 && b.c.ok >= 3 ? b : null;
        if (hit && !(g.q.id !== hit.q.id && g.c.valid && !hit.c.valid)) {
          const [cls, lab] = VERD(hit.c), dup = found.has(hit.q.id);
          if (hit.c.valid && !dup) { found.set(hit.q.id, 1); rate(hit.q.id, Rating.Good); }
          if (!hit.c.valid) again.push(l);
          out += `<section class="card"><p class="verdict ${cls}">${lab}${dup ? ', déjà donnée' : ''}</p>${colored(hit.c, false)}${hit.c.missing ? `<p class="muted">Il manque ${pl(hit.c.missing, 'mot', 'mots')}. Ajoute [...] si la coupe est voulue.</p>` : ''}<p class="src">${src(hit.q)}</p></section>`;
        } else if (g && g.c.valid) {
          out += `<section class="card"><p class="verdict mid">Exacte, mais hors du choix demandé</p>${colored(g.c)}<p class="src">${src(g.q)}</p>${chips(g.q)}</section>`;
        } else {
          again.push(l);
          out += `<section class="card"><p class="verdict bad">Pas dans ton recueil</p><p class="words">${esc(l)}</p><p class="muted">Si elle existe, ajoute-la depuis l’accueil pour qu’elle soit reconnue.</p></section>`;
        }
      }
      if (found.size === want.length) return finish();
      ask(out, again.join('\n'));
    };
    $('#end').onclick = finish;
  };
  const finish = () => {
    show('Un thème', `${head()}<div class="list">${want.slice().sort((a, b) => found.has(b.id) - found.has(a.id)).map(q => `<section class="card"><p class="verdict ${found.has(q.id) ? 'good' : 'bad'}">${found.has(q.id) ? 'Trouvée' : 'Pas donnée'}</p>${full(q)}</section>`).join('')}</div>
      <button class="primary wide" id="again">Un autre thème</button>`);
    $('#again').onclick = () => { filt.theme = ''; byTheme(); };
  };
  ask();
}

/* Coupe une citation en deux, de préférence après une ponctuation, vers le milieu. */
function halves(text) {
  const w = text.split(' '); if (w.length < 5) return null;
  let bi = 0, bs = -9;
  for (let i = 2; i <= w.length - 2; i++) {
    const s = (/[,;:.!?]$/.test(w[i - 1]) ? 0.25 : 0) - Math.abs(i / w.length - 0.5) - (/^(d|l|de|du|des|le|la|les|un|une|à|et|que|qui|ne|se|[;:!?/])$/i.test(w[i - 1]) ? 0.15 : 0) - (/^[;:!?»/]$/.test(w[i]) ? 1 : 0);
    if (s > bs) { bs = s; bi = i; }
  }
  return [w.slice(0, bi).join(' '), w.slice(bi).join(' ')];
}
function drill(mode) {
  let list = shuffle(pool());
  if (mode === 'suite' || mode === 'qsuite') list = list.filter(q => halves(q.text));
  list = list.slice(0, 10);
  let i = 0, ok = 0;
  const top = () => `<div class="progress-line"><span>${NAMES[mode]}</span><span>${i + 1} sur ${list.length}</span></div>`;
  const next = () => { i++; step(); };
  const after = '<button class="primary wide" id="nx">Suivante</button>';
  const step = () => {
    if (i >= list.length) return endSession(ok, list.length);
    const q = list[i];
    if (mode === 'suite') {
      const [a, b] = halves(q.text);
      show('Compléter la suite', `${top()}<section class="card">${chips(q)}<blockquote>« ${esc(a)} …</blockquote><p class="src">${src(q)}</p></section>
        ${answerBox('Écris ou dicte la suite')}<div class="tools">${micBtn('ans')}<button id="no">Je ne sais plus</button></div><button class="primary wide" id="ok">Vérifier</button>`);
      bindMic();
      const verify = v => {
        const c1 = Verif.check(v, b, lexicon), c2 = Verif.check(v, q.text, lexicon), c = c2.score > c1.score ? c2 : c1; // la citation entière est acceptée aussi
        if (c.valid) ok++;
        const [cls, lab] = VERD(c);
        show('Compléter la suite', `${top()}<section class="card"><p class="verdict ${v ? cls : 'bad'}">${v ? lab : 'La voici'}</p>${v ? colored(c) : ''}${full(q)}</section>
          ${v && !c.valid ? '<button class="link" id="mine">Je compte juste quand même</button>' : ''}${after}`);
        if ($('#mine')) $('#mine').onclick = () => { ok++; next(); };
        $('#nx').onclick = next;
      };
      $('#ok').onclick = () => { const v = $('#ans').value.trim(); if (v) verify(v); else toast('Écris ta réponse, ou touche « Je ne sais plus ».'); };
      $('#no').onclick = () => verify('');
      return;
    }
    let head, opts, good;
    const pick3 = (cands, key) => { const s = new Set([key]); const o = []; for (const c of cands) if (!s.has(c) && o.length < 3) { s.add(c); o.push(c); } return o; };
    if (mode === 'qsuite') {
      const [a, b] = halves(q.text); good = b;
      const near = shuffle(quotes.filter(x => x.id !== q.id && halves(x.text))).sort((x, y) => (y.author === q.author) + y.themes.some(t => q.themes.includes(t)) - (x.author === q.author) - x.themes.some(t => q.themes.includes(t)))
        .slice(0, 14).sort((x, y) => Math.abs(halves(x.text)[1].length - b.length) - Math.abs(halves(y.text)[1].length - b.length));
      opts = pick3(near.map(x => halves(x.text)[1]), good);
      head = `<p class="muted">Quelle est la suite ?</p><blockquote>« ${esc(a)} …</blockquote><p class="src">${src(q)}</p>`;
    } else if (mode === 'qauteur') {
      const lab = x => `${x.author}, ${x.work}`; good = lab(q);
      opts = pick3(shuffle(active().filter(x => x.type === q.type && x.author !== q.author)).map(lab).concat(shuffle(quotes.filter(x => x.author !== q.author)).map(lab)), good);
      if (q.author === 'Platon') { const o = q.work === 'Ion' ? 'Platon, La République, livre X' : 'Platon, Ion'; opts = [o, ...opts.filter(x => x !== o)].slice(0, 3); }
      head = `<p class="muted">Auteur et ouvrage ?</p><blockquote>« ${esc(q.text)} »</blockquote>`;
    } else {
      good = T(q.themes[0]); opts = pick3(shuffle(Object.keys(base.themes).filter(k => !q.themes.includes(k))).map(T), good);
      head = `<p class="muted">À quel thème la rattacher ?</p><blockquote>« ${esc(q.text)} »</blockquote><p class="src">${src(q)}</p>`;
    }
    const all = shuffle([good, ...opts]);
    show(NAMES[mode], `${top()}<section class="card">${head}</section><div class="opts">${all.map((o, k) => `<button class="${mode === 'qsuite' ? 'q' : ''}" data-k="${k}">${mode === 'qsuite' ? '… ' : ''}${esc(o)}</button>`).join('')}</div><div id="aft"></div>`);
    on('[data-k]', b => {
      const right = all[b.dataset.k] === good; if (right) ok++;
      app.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (all[x.dataset.k] === good) x.classList.add('right'); });
      if (!right) b.classList.add('wrong');
      $('#aft').innerHTML = `<p class="verdict ${right ? 'good' : 'bad'}">${right ? 'Juste' : 'Faux'}</p>${mode === 'qsuite' ? '' : `<section class="card">${full(q)}${q.idea ? `<p class="idea">${esc(q.idea)}</p>` : ''}</section>`}${after}`;
      $('#nx').onclick = next; $('#nx').focus();
    });
  };
  step();
}

/* ---------- Ajouter ---------- */
const blank = () => ({ text: '', author: '', work: '', ref: '', who: '', idea: '', themes: [], type: '', note: '', status: 'cours' });
const isProg = (a, w) => PROG.some(p => p[0] === a && p[1] === w);
function dataLists() {
  const u = k => [...new Set(quotes.map(q => q[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')).map(v => `<option value="${esc(v)}">`).join('');
  return `<datalist id="dl-a">${u('author')}</datalist><datalist id="dl-w">${u('work')}</datalist>`;
}
function fields(q, i) {
  return `<label>Citation<textarea id="q-text-${i}" lang="fr">${esc(q.text)}</textarea></label>${micBtn('q-text-' + i)}
    <label>Auteur<input id="q-author-${i}" list="dl-a" value="${esc(q.author)}" placeholder="À compléter"></label>
    <label>Ouvrage<input id="q-work-${i}" list="dl-w" value="${esc(q.work)}" placeholder="À compléter"></label>
    <button type="button" data-find="${i}">Chercher l’auteur et l’ouvrage en ligne</button><div class="hits" id="hits-${i}"></div>
    <label>Page ou chapitre<input id="q-ref-${i}" value="${esc(q.ref)}"></label>
    <fieldset><legend>Thèmes</legend><div class="chips">${Object.keys(base.themes).map(k => `<button type="button" class="chip" data-th="${i}:${k}" aria-pressed="${q.themes.includes(k)}">${esc(T(k))}</button>`).join('')}</div></fieldset>
    <label>L’idée en une phrase (sert de question en révision)<input id="q-idea-${i}" value="${esc(q.idea)}"></label>`;
}
function bindFields(list) {
  on('[data-th]', b => { const [i, k] = b.dataset.th.split(':'), t = list[i].themes; const p = t.includes(k); list[i].themes = p ? t.filter(x => x !== k) : t.concat(k); b.setAttribute('aria-pressed', !p); });
  on('[data-find]', b => findOnline(list, +b.dataset.find, b));
  bindMic();
}
function readFields(list) {
  list.forEach((q, i) => { for (const k of ['text', 'author', 'work', 'ref', 'idea']) { const e = document.getElementById(`q-${k}-${i}`); if (e) q[k] = e.value.trim(); } });
}
async function findOnline(list, i, b) {
  const box = document.getElementById('hits-' + i), text = document.getElementById('q-text-' + i).value.trim();
  if (text.split(/\s+/).length < 3) return toast('Écris d’abord la citation.');
  b.disabled = true; box.textContent = 'Recherche sur Wikisource et Wikiquote…';
  try {
    const r = await Import.lookup(text);
    if (!box.isConnected) return;
    box.innerHTML = r.length ? '' : 'Rien trouvé avec ces mots exacts. La phrase est peut-être inexacte, ou d’une traduction protégée : vérifie dans le livre avant de l’apprendre.';
    for (const h of r.slice(0, 5)) {
      const d = document.createElement('div');
      d.innerHTML = `<b>${esc(h.author || h.title)}</b>${h.work ? `, <i>${esc(h.work)}</i>` : ''}<br><span class="muted">${esc(h.snippet)}</span><br><a class="link" href="${esc(h.link)}" target="_blank" rel="noopener">${h.site}</a> <button type="button" class="link">Utiliser</button>`;
      d.querySelector('button').onclick = () => { if (h.author) document.getElementById('q-author-' + i).value = h.author; if (h.work) document.getElementById('q-work-' + i).value = h.work; box.textContent = h.work ? '' : 'Auteur rempli. L’ouvrage est indiqué dans l’extrait ou sur la page Wikiquote.'; };
      box.append(d);
    }
  } catch (e) { box.textContent = 'Recherche impossible ici : pas de connexion, ou version d’aperçu. Tu peux compléter à la main.'; }
  b.disabled = false;
}
function commit(q) {
  const id = q.id || 'moi-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  store.mine[id] = Object.assign(blank(), q, { id, type: q.type || (isProg(q.author, q.work) ? 'oeuvre' : 'amorce') });
  delete store.gone[id]; delete store.mine[id].on; delete store.mine[id].dup;
}
const missing = q => [!q.text && 'le texte', !q.author && 'l’auteur', !q.work && 'l’ouvrage', !q.themes.length && 'un thème'].filter(Boolean);
function add() {
  const one = [blank()];
  show('Ajouter des citations', `${dataLists()}
    <section class="card form"><h2>Depuis un fichier ou une photo</h2>
      <label class="file">Choisir un PDF, un Word, un texte ou une photo<input type="file" id="file" accept=".pdf,.docx,.txt,.md,image/*"></label>
      <p id="prog" class="muted" role="status"></p>
      <p class="muted small">Le fichier est lu sur ton appareil, il n’est envoyé nulle part. Les passages entre guillemets « » sont repérés, puis tu choisis.</p></section>
    <section class="card form"><h2>Écrire ou dicter</h2>${fields(one[0], 0)}<button class="primary" id="save">Enregistrer</button></section>`);
  bindFields(one);
  $('#save').onclick = () => {
    readFields(one); const q = one[0], m = missing(q);
    if (m.length) return toast('Il manque ' + m.join(', ') + '.');
    const dup = Verif.best(q.text, quotes, lexicon);
    const go = () => { commit(q); save(); rebuild(); toast('Citation ajoutée.'); add(); };
    if (dup && dup.c.score > 0.9 && dup.c.cut === 0) confirmBox(`Elle ressemble à une citation déjà présente : « ${dup.q.text} »`, 'Ajouter quand même', go); else go();
  };
  $('#file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const p = $('#prog');
    try {
      const r = await Import.readFile(f, m => { p.textContent = m; });
      if (p.isConnected) open(() => reviewImport(r));
    } catch (err) { p.textContent = 'Lecture impossible. ' + (err && err.message ? err.message : ''); }
    e.target.value = '';
  };
}
function reviewImport(r) {
  if (!r.list) {
    r.list = Import.extract(r.text).map(x => {
      const q = Object.assign(blank(), x), b = Verif.best(q.text, quotes, lexicon);
      q.dup = !!(b && b.c.score > 0.85 && b.c.ok >= 3); q.on = !q.dup && q.text.split(/\s+/).length >= 6; return q;
    });
  }
  const L = r.list, nd = L.filter(q => q.dup).length;
  show('Citations repérées', `${dataLists()}<p>${L.length ? `${pl(L.length, 'passage', 'passages')} entre guillemets${nd ? `, dont ${nd} déjà dans ton recueil` : ''}. Coche ceux à garder et complète-les.` : 'Aucun passage entre guillemets.'}${r.scanned ? ' Des pages ont été lues comme des images : relis chaque mot.' : ''}${r.unread ? ` ${pl(r.unread, 'page contient', 'pages contiennent')} des images que je n’ai pas pu lire ici.` : ''}</p>
    <div class="list form">${L.map((q, i) => `<div class="imp${q.on ? '' : ' off'}" id="imp-${i}"><label class="row" style="display:flex"><input type="checkbox" data-on="${i}"${q.on ? ' checked' : ''}><span class="q">${esc(q.text.slice(0, 90))}${q.text.length > 90 ? '…' : ''}${q.dup ? ' <span class="muted">(déjà présente)</span>' : ''}</span></label>${fields(q, i)}</div>`).join('')}</div>
    <details class="card" style="margin-top:16px"${L.length ? '' : ' open'}><summary>Prendre un autre passage du texte</summary>
      <p class="muted small">Sélectionne la phrase dans le texte, puis touche le bouton.</p><textarea id="raw" readonly style="min-height:260px;font-size:15px">${esc(r.text)}</textarea><button id="sel" class="wide">Garder la sélection</button></details>
    <div class="sticky"><button class="primary" id="save">Enregistrer les citations cochées</button></div>`);
  bindFields(L);
  app.querySelectorAll('[data-on]').forEach(c => { c.onchange = () => { L[c.dataset.on].on = c.checked; $('#imp-' + c.dataset.on).classList.toggle('off', !c.checked); }; });
  $('#sel').onclick = () => {
    const a = $('#raw'), t = a.value.slice(a.selectionStart, a.selectionEnd).replace(/\s+/g, ' ').trim();
    if (t.split(' ').length < 3) return toast('Sélectionne d’abord une phrase dans le texte.');
    readFields(L); L.unshift(Object.assign(blank(), { text: t, themes: Import.themes(t), on: true })); reviewImport(r);
  };
  $('#save').onclick = () => {
    readFields(L); const keep = L.filter(q => q.on);
    if (!keep.length) return toast('Coche au moins une citation.');
    const bad = keep.find(q => missing(q).length);
    if (bad) { $('#imp-' + L.indexOf(bad)).scrollIntoView({ block: 'start' }); return toast('Il manque ' + missing(bad).join(', ') + '.'); }
    keep.forEach(commit); save(); rebuild(); toast(pl(keep.length, 'citation ajoutée.', 'citations ajoutées.')); home();
  };
}

/* ---------- Recueil ---------- */
const lf = { s: '', author: '', theme: '', st: '' };
function library() {
  const au = [...new Set(quotes.map(q => q.author))].sort((a, b) => a.localeCompare(b, 'fr'));
  show('Mes citations', `<div class="filters"><input id="s" type="search" placeholder="Chercher un mot" aria-label="Chercher un mot" value="${esc(lf.s)}">
      <select id="l-author" aria-label="Auteur">${opt('', 'Tous les auteurs', lf.author)}${au.map(a => opt(a, a, lf.author)).join('')}</select>
      <select id="l-theme" aria-label="Thème">${opt('', 'Tous les thèmes', lf.theme)}${Object.keys(base.themes).map(k => opt(k, T(k), lf.theme)).join('')}</select>
      <select id="l-st" aria-label="Type">${opt('', 'Tout', lf.st)}${opt('oeuvre', 'Œuvres au programme', lf.st)}${opt('amorce', 'Amorces', lf.st)}${opt('verif', 'À vérifier', lf.st)}${opt('moi', 'Ajoutées par moi', lf.st)}</select></div><p class="muted" id="nb"></p><div class="list" id="list"></div>`);
  const draw = () => {
    const s = Verif.fold(lf.s);
    const l = quotes.filter(q => (!lf.author || q.author === lf.author) && (!lf.theme || q.themes.includes(lf.theme)) &&
      (!lf.st || (lf.st === 'verif' ? q.status === 'verif' : lf.st === 'moi' ? q.id.startsWith('moi-') : q.type === lf.st)) && (!s || Verif.fold(q.text + ' ' + q.author + ' ' + q.work + ' ' + q.idea).includes(s)));
    $('#nb').textContent = pl(l.length, 'citation', 'citations');
    $('#list').innerHTML = l.map(q => `<button class="item" data-q="${esc(q.id)}"><span class="q">${esc(q.text)}</span><small>${src(q)}</small>${q.status === 'verif' ? '<span class="flag">À vérifier</span>' : ''}</button>`).join('');
    on('[data-q]', b => open(() => detail(b.dataset.q)));
  };
  $('#s').oninput = e => { lf.s = e.target.value; draw(); };
  for (const k of ['author', 'theme', 'st']) $('#l-' + k).onchange = e => { lf[k] = e.target.value; draw(); };
  draw();
}
function detail(id) {
  const q = byId[id]; if (!q) return back();
  const c = cardOf(id);
  show('Citation', `<section class="card">${chips(q)}${full(q)}${q.idea ? `<p class="idea">${esc(q.idea)}</p>` : ''}
      <p class="muted small">${{ src: 'Texte contrôlé dans une source en ligne.', cours: 'Texte recopié de ton cours ou saisi par toi : l’édition fait foi.', verif: 'À vérifier : exclue des révisions et des exercices.' }[q.status] || ''}
      ${c ? `Prochaine révision : ${c.due < endOfDay() ? 'aujourd’hui' : c.due.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.` : 'Pas encore apprise.'}</p></section>
    ${links().filter(l => l.q === id).map(l => `<section class="card"><p class="muted">Relié à « ${esc(l.subject)} »</p>${linkHtml(l)}</section>`).join('')}
    <div class="actions">${q.status === 'verif' ? '<button class="primary" id="val">Je l’ai vérifiée, je veux l’apprendre</button>' : ''}<button id="ed">Modifier</button><button class="danger" id="del">Supprimer</button></div>`);
  if ($('#val')) $('#val').onclick = () => { commit({ ...q, status: 'cours' }); save(); rebuild(); toast('Elle entre dans tes révisions.'); detail(id); };
  $('#ed').onclick = () => open(() => edit(id));
  $('#del').onclick = () => confirmBox('Supprimer cette citation et son historique de révision ?', 'Supprimer', () => { store.gone[id] = 1; delete store.mine[id]; delete store.cards[id]; save(); rebuild(); back(); });
}
function edit(id) {
  const l = [{ ...byId[id], themes: byId[id].themes.slice() }];
  show('Modifier', `${dataLists()}<section class="card form">${fields(l[0], 0)}<button class="primary" id="save">Enregistrer</button></section>`);
  bindFields(l);
  $('#save').onclick = () => { readFields(l); const m = missing(l[0]); if (m.length) return toast('Il manque ' + m.join(', ') + '.'); commit(l[0]); save(); rebuild(); back(); };
}

/* ---------- Progression ---------- */
function progress() {
  const known = q => { const c = cardOf(q.id); return c && c.state !== State.New && c.state !== State.Learning && c.state !== State.Relearning; };
  const row = (name, l) => { const n = l.length || 1, m = l.filter(q => (cardOf(q.id) || {}).stability >= MASTERED).length, k = l.filter(q => store.cards[q.id]).length;
    return `<div class="prow"><div class="row"><span class="chap-name">${name}</span><span class="count">${k} ${k > 1 ? 'vues' : 'vue'} sur ${l.length}</span></div><div class="bar"><span class="b-mastered" style="width:${m / n * 100}%"></span><span class="b-learning" style="width:${(k - m) / n * 100}%"></span></div></div>`; };
  const A = active(), cols = [['Platon', 'Platon'], ['Zola', 'Émile Zola'], ['Woolf', 'Virginia Woolf']];
  const cell = (k, a) => { const n = A.filter(q => q.type === 'oeuvre' && q.author === a && q.themes.includes(k)); const s = n.filter(known).length; return `<td class="${n.length ? '' : 'zero'}">${n.length ? `${s}/${n.length}` : '0'}</td>`; };
  const d = Object.values(store.days), rev = d.reduce((s, x) => s + x.n, 0), ok = d.reduce((s, x) => s + x.ok, 0);
  show('Ma progression', `<section class="card">${PROG.map(([a, w]) => row(`${esc(a)}, <i>${esc(w)}</i>`, A.filter(q => q.work === w && q.author === a))).join('')}${row('Amorces', A.filter(q => q.type === 'amorce'))}
      <p class="legend"><span class="l-mastered">acquises</span><span class="l-learning">en cours</span></p>
      <p class="muted">${rev ? `${pl(rev, 'réponse', 'réponses')} depuis le début, ${Math.round(ok / rev * 100)} % réussies.` : 'Aucune révision pour l’instant.'}</p></section>
    <section class="card"><h2>De quoi argumenter sur chaque thème ?</h2><p class="muted">Citations sues sur citations disponibles. En rouge, l’œuvre n’a aucune citation pour ce thème : à compléter.</p>
      <table class="cover"><thead><tr><th>Thème</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${Object.keys(base.themes).map(k => `<tr><th>${esc(T(k))}</th>${cols.map(c => cell(k, c[1])).join('')}</tr>`).join('')}</tbody></table></section>`);
}

/* ---------- Réglages ---------- */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
async function download(name, text) {
  if (window.claude && window.claude.use) { const d = await window.claude.use('downloads').catch(() => null); if (d) return d.save({ filename: name, data: text }).catch(() => toast('Enregistrement annulé.')); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function merge(d) {
  if (!d || d.app !== KEY || !d.cards || !d.mine) throw new Error('format');
  Object.assign(store.mine, d.mine);
  for (const id in d.gone || {}) { store.gone[id] = 1; }
  for (const id in d.mine) delete store.gone[id];
  Object.assign(store.subj, d.subj); Object.assign(store.links, d.links);
  for (const id in d.cards) { const a = store.cards[id], b = d.cards[id]; if (!a || (b.last_review || '') > (a.last_review || '')) store.cards[id] = b; }
  for (const k in d.days || {}) if (!store.days[k] || d.days[k].n > store.days[k].n) store.days[k] = d.days[k];
}
function settings() {
  const alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iphone|ipad|ipod/i.test(navigator.userAgent), preview = !!window.claude;
  show('Réglages', `<section class="card form"><h2>Révisions</h2>
      <label>Date de l’épreuve écrite<input type="date" id="exam" value="${esc(store.set.exam)}"></label><p class="muted small">Une fois la date indiquée, chaque citation apprise revient au moins une fois avant l’épreuve.</p>
      <label>Nouvelles citations par jour<input type="number" id="new" min="0" max="50" inputmode="numeric" value="${store.set.newPerDay}"></label>
      <label>Exigence<select id="ret">${[[0.85, 'Allégée (85 % de rappel visé)'], [0.9, 'Normale (90 %)'], [0.95, 'Concours proche (95 %, beaucoup plus de révisions)']].map(([v, l]) => `<option value="${v}"${v === store.set.retention ? ' selected' : ''}>${l}</option>`).join('')}</select></label></section>
    ${preview ? '' : `<section class="card"><h2>Installer</h2>${alone ? '<p>L’application est installée.</p>' : installEvt ? '<button class="primary wide" id="inst">Installer sur cet appareil</button>' : ios ? '<p>Dans Safari : bouton <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>.</p>' : '<p>Dans Chrome : menu <b>⋮</b>, puis <b>Installer l’application</b>.</p>'}<p class="muted small">Une fois installée, elle marche sans connexion.</p></section>`}
    <section class="card form"><h2>Sauvegarde</h2><p class="muted small">Tes citations et ta progression restent sur cet appareil. Exporte-les pour changer de téléphone ou les retrouver sur l’ordinateur.</p>
      <button id="exp">Exporter dans un fichier</button><label class="file">Importer une sauvegarde<input type="file" id="imp" accept=".json,application/json"></label><button class="danger" id="wipe">Effacer ma progression</button></section>`);
  $('#exam').onchange = e => { store.set.exam = e.target.value; save(); };
  $('#new').onchange = e => { store.set.newPerDay = Math.max(0, Math.min(50, +e.target.value || 0)); save(); };
  $('#ret').onchange = e => { store.set.retention = +e.target.value; save(); };
  if ($('#inst')) $('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; settings(); };
  $('#exp').onclick = () => download(`citations-philo-${dayKey()}.json`, JSON.stringify({ app: KEY, mine: store.mine, gone: store.gone, cards: store.cards, days: store.days, subj: store.subj, links: store.links }));
  $('#imp').onchange = async e => { try { merge(JSON.parse(await e.target.files[0].text())); save(); rebuild(); toast('Sauvegarde importée.'); } catch (err) { toast('Ce fichier n’est pas une sauvegarde de l’application.'); } e.target.value = ''; };
  $('#wipe').onclick = () => confirmBox('Effacer toute ta progression ? Tes citations et tes phrases d’analyse sont conservées.', 'Effacer', () => { store.cards = {}; store.days = {}; save(); toast('Progression effacée.'); });
}

/* ---------- Démarrage ---------- */
(async () => {
  try { base = await fetch('data/citations.json').then(r => { if (!r.ok) throw 0; return r.json(); }); } catch (e) { app.innerHTML = '<p class="warn">Impossible de charger les citations. Vérifie ta connexion pour ce premier lancement.</p>'; return; }
  rebuild(); home(); badge();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && !window.claude && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !stack.length && quotes.length) home(); });
