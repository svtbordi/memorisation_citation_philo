/* Relier une citation à un sujet : la citation est corrigée mot à mot, la phrase d'analyse est contrôlée sur sa forme
   seulement. Le fond reste jugé par l'étudiant ou son professeur. Chargé avant app.js, dont il utilise les fonctions. */
const POS = { pour: 'Elle appuie le sujet', nuance: 'Elle le nuance', contre: 'Elle le contredit' };
const EMPTY = /\b(cette|la) (citation|phrase) (nous )?(montre|illustre|prouve|signifie|veut dire|dit|parle|explique)|\b(on voit|cela montre|ca montre|ceci montre)\b/;
const STOP = new Set('cette celui celle ceux elle elles nous vous leur leurs dans avec sans pour mais donc comme plus moins tout tous toute toutes meme memes etre sont etait avoir fait faire ainsi alors aussi bien quand dont quel quelle chaque entre vers sous rien jamais toujours seulement encore autre autres'.split(' '));
const subjects = () => base.subjects.concat(Object.values(store.subj));
const links = () => Object.values(store.links).sort((a, b) => b.at - a.at);
const content = s => Verif.words(s).map(w => w.key).filter(k => k.length > 3 && !STOP.has(k));
/* Même famille de mots : « beau » et « beauté », « visible » et « vision ». */
function kin(a, b) {
  if (Verif.same(a, b)) return true;
  let n = 0; while (n < a.length && a[n] === b[n]) n++;
  return n >= Math.max(4, Math.min(a.length, b.length) - 2);
}
const keysOf = s => (s.words && s.words.length ? s.words.map(Verif.fold) : content(s.text));
/* Contrôles de forme : [réussi, message]. */
function formChecks(txt, s, q) {
  const all = Verif.words(txt), c = content(txt), qc = content(q.text), keys = keysOf(s);
  const hit = all.map(w => w.key).filter(k => k.length > 2 && keys.some(x => kin(k, x)));
  const fromQ = c.filter(k => qc.some(x => kin(k, x))), copy = c.length ? fromQ.length / c.length : 0;
  const out = [
    hit.length ? [true, 'Tu reprends un mot du sujet.'] : [false, `Aucun mot du sujet n’apparaît (${keys.slice(0, 4).join(', ')}…). Le lien reste à écrire.`],
    fromQ.length ? [true, 'Tu t’appuies sur un mot précis de la citation.'] : [false, 'Aucun mot de la citation n’est commenté. Prends-en un et dis ce qu’il implique.'],
  ];
  if (copy > 0.5 && c.length > 3) out.push([false, 'La phrase reprend surtout les mots de la citation : elle risque de la répéter au lieu de l’expliquer.']);
  if (EMPTY.test(Verif.fold(txt))) out.push([false, 'Évite « cette citation montre que… » : pars de l’idée, ou du personnage qui parle.']);
  if (all.length < 12) out.push([false, `${pl(all.length, 'mot', 'mots')} : c’est court pour dire à la fois ce que la citation signifie et ce qu’elle apporte au sujet.`]);
  if (all.length > 70) out.push([false, `${all.length} mots : resserre, une phrase d’analyse doit rester lisible.`]);
  return out;
}
const subjCard = s => `<section class="card"><p class="muted">${s.author ? 'Sujet' : 'Ton sujet'}</p><blockquote>« ${esc(s.text)} »</blockquote>${s.author ? `<p class="src">${esc(s.author)}${s.work ? `, <i>${esc(s.work)}</i>` : ''}</p>` : ''}
  <p class="muted">En quoi cette affirmation éclaire-t-elle ta lecture des œuvres au programme ?</p></section>`;

let lk = null; // exercice en cours : garde le brouillon quand on revient en arrière
const lkSel = { s: '', author: '' };
function linkSetup() {
  const L = subjects(), au = [...new Set(PROG.map(p => p[0]))], n = links().length;
  if (!L.some(s => s.id === lkSel.s)) lkSel.s = '';
  show('Relier à un sujet', `<section class="card form">
      <label>Sujet<select id="k-s">${opt('', 'Au hasard', lkSel.s)}${L.map(s => opt(s.id, (s.author ? s.author + ' : ' : 'Mon sujet : ') + s.text, lkSel.s)).join('')}</select></label>
      <label>Œuvre à mobiliser<select id="k-a">${opt('', 'Au choix', lkSel.author)}${au.map(a => opt(a, a, lkSel.author)).join('')}</select></label>
      <button class="primary" id="go">Commencer</button></section>
    <div class="actions"><button id="new">Ajouter un sujet<small>Un sujet donné en classe, par exemple</small></button>
      ${n ? `<button id="mine">${pl(n, 'phrase d’analyse gardée', 'phrases d’analyse gardées')}<small>À relire avant une dissertation</small></button>` : ''}
      ${store.subj[lkSel.s] ? '<button class="danger" id="del">Supprimer ce sujet</button>' : ''}</div>
    <p class="muted small">Les sujets proposés sont composés pour l’entraînement à partir des amorces du recueil. Ce ne sont pas des annales.</p>`);
  $('#k-s').onchange = e => { lkSel.s = e.target.value; linkSetup(); };
  $('#k-a').onchange = e => { lkSel.author = e.target.value; };
  $('#go').onclick = () => { const s = L.find(x => x.id === lkSel.s) || L[Math.random() * L.length | 0]; open(() => linkAsk(s)); };
  $('#new').onclick = () => open(subjectForm);
  if ($('#mine')) $('#mine').onclick = () => open(linkList);
  if ($('#del')) $('#del').onclick = () => confirmBox('Supprimer ce sujet ? Tes phrases d’analyse sont conservées.', 'Supprimer', () => { delete store.subj[lkSel.s]; save(); linkSetup(); });
}
function subjectForm() {
  let th = [];
  show('Ajouter un sujet', `<section class="card form"><label>Sujet<textarea id="s-text" lang="fr" placeholder="Une citation ou une question"></textarea></label>${micBtn('s-text')}
      <label>Auteur (facultatif)<input id="s-author"></label><label>Ouvrage (facultatif)<input id="s-work"></label>
      <fieldset><legend>Thèmes concernés, pour proposer des citations</legend><div class="chips">${Object.keys(base.themes).map(k => `<button type="button" class="chip" data-th="${k}" aria-pressed="false">${esc(T(k))}</button>`).join('')}</div></fieldset>
      <button class="primary" id="save">Enregistrer</button></section>`);
  bindMic();
  on('[data-th]', b => { const k = b.dataset.th, p = th.includes(k); th = p ? th.filter(x => x !== k) : th.concat(k); b.setAttribute('aria-pressed', !p); });
  $('#save').onclick = () => {
    const text = $('#s-text').value.trim().replace(/^[«"“\s]+|[»"”\s]+$/g, '');
    if (!content(text).length) return toast('Écris d’abord le sujet.');
    const id = 'sujet-' + Date.now().toString(36);
    store.subj[id] = { id, text, author: $('#s-author').value.trim(), work: $('#s-work').value.trim(), themes: th };
    save(); lkSel.s = id; toast('Sujet ajouté.'); back();
  };
}
/* Citations du programme utilisables pour ce sujet. */
function fitting(s, author) {
  const l = active().filter(q => q.type === 'oeuvre' && (!author || q.author === author)), t = l.filter(q => q.themes.some(x => s.themes.includes(x)));
  return t.length ? t : l;
}
function linkAsk(s) {
  if (!lk || lk.s.id !== s.id) lk = { s, cit: '', txt: '', pos: '', given: null };
  const kept = links().filter(l => l.s === s.id), g = lk.given;
  show('Relier à un sujet', `${subjCard(s)}${kept.length ? `<p class="muted">Déjà relié à ce sujet : ${kept.map(l => `${esc(l.author)} (${{ pour: 'appuie', nuance: 'nuance', contre: 'contredit' }[l.pos]})`).join(', ')}.</p>` : ''}
    <div class="form">
    ${g ? `<section class="card"><p class="muted">Citation proposée</p>${full(g)}</section>` : `<label>1. Ta citation, de mémoire${lkSel.author ? ` (${esc(lkSel.author)})` : ''}<textarea id="ans" lang="fr" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="[...] pour un passage coupé"></textarea></label>`}
    <div class="tools">${g ? '' : micBtn('ans')}<button type="button" id="give">${g ? 'Une autre citation' : 'Propose-m’en une'}</button></div>
    <fieldset><legend>2. Par rapport au sujet</legend><div class="chips">${Object.entries(POS).map(([k, l]) => `<button type="button" class="chip" data-pos="${k}" aria-pressed="${lk.pos === k}">${l}</button>`).join('')}</div></fieldset>
    <label>3. Ta phrase d’analyse<textarea id="an" lang="fr" placeholder="Explique un mot de la citation, puis ce qu’il apporte au sujet"></textarea></label>
    <div class="tools">${micBtn('an')}</div></div>
    <button class="primary wide" id="ok">Vérifier</button>`);
  if (!g) $('#ans').value = lk.cit; $('#an').value = lk.txt; bindMic();
  const keep = () => { if ($('#ans')) lk.cit = $('#ans').value; lk.txt = $('#an').value; };
  if ($('#ans')) $('#ans').oninput = keep; $('#an').oninput = keep;
  on('[data-pos]', b => { lk.pos = b.dataset.pos; app.querySelectorAll('[data-pos]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#give').onclick = () => {
    const l = fitting(s, lkSel.author), other = l.filter(q => !g || q.id !== g.id);
    if (!l.length) return toast('Aucune citation de cet auteur dans ton recueil.');
    lk.given = shuffle(other.length ? other : l)[0]; linkAsk(s);
  };
  $('#ok').onclick = () => {
    keep();
    if (!g && !lk.cit.trim()) return toast('Donne une citation, ou touche « Propose-m’en une ».');
    if (!lk.pos) return toast('Indique si elle appuie, nuance ou contredit le sujet.');
    if (!lk.txt.trim()) return toast('Écris ta phrase d’analyse.');
    linkCheck(s);
  };
}
function linkCheck(s) {
  let q = lk.given, head = '';
  if (!q) {
    const b = Verif.best(lk.cit, quotes, lexicon), hit = b && b.c.score >= 0.45 && b.c.ok >= 3 ? b : null;
    if (!hit) {
      show('Correction', `<section class="card"><p class="verdict bad">Citation absente de ton recueil</p><p class="words">${esc(lk.cit)}</p><p class="muted">Je ne peux pas la vérifier. Reprends-la, ou ajoute-la d’abord depuis l’accueil.</p></section><button class="primary wide" id="redo">Reprendre</button>`);
      $('#redo').onclick = () => linkAsk(s); return;
    }
    q = hit.q; const [cls, lab] = VERD(hit.c);
    const last = (cardOf(q.id) || {}).last_review;
    if (hit.c.valid && q.status !== 'verif' && !(last && dayKey(last) === dayKey())) rate(q.id, Rating.Good); // une seule fois par jour
    head = `<p class="verdict ${cls}">${lab}</p>${colored(hit.c)}`;
  }
  const warn = [];
  if (q.type !== 'oeuvre') warn.push('Cette citation ne vient pas des trois œuvres : garde-la pour l’amorce, pas pour argumenter.');
  if (q.status === 'verif') warn.push('Cette citation est encore à vérifier.');
  if (lkSel.author && q.author !== lkSel.author) warn.push(`Tu avais choisi de mobiliser ${esc(lkSel.author)}.`);
  if (s.themes.length && !q.themes.some(t => s.themes.includes(t))) warn.push(`Dans ton recueil, elle est rangée sous « ${q.themes.map(t => esc(T(t))).join(' », « ')} ». Le lien avec ce sujet est possible, mais il faut le justifier.`);
  const checks = formChecks(lk.txt, s, q), others = shuffle(fitting(s).filter(x => x.author !== q.author)).slice(0, 4);
  show('Correction', `<section class="card">${head}${full(q)}${q.idea ? `<p class="idea">${esc(q.idea)}</p>` : ''}${warn.map(w => `<p class="note">${w}</p>`).join('')}</section>
    <section class="card"><p class="lbl">Ta phrase (${POS[lk.pos].toLowerCase()})</p><p class="idea">${esc(lk.txt.trim())}</p>
      <ul class="checks">${checks.map(([ok, m]) => `<li class="${ok ? 'yes' : 'no'}">${esc(m)}</li>`).join('')}</ul>
      <p class="muted small">L’application contrôle la forme. Elle ne sait pas dire si ton idée est juste.</p></section>
    <section class="card"><h2>À toi de juger</h2><ul class="facts"><li>Si tu remplaces la citation par une autre, ta phrase marche-t-elle encore ? Alors elle est trop vague.</li><li>Est-elle fidèle au contexte : qui parle, à qui, et l’auteur est-il d’accord ?</li><li>Le sujet sort-il précisé, limité ou contredit, et pas seulement répété ?</li></ul></section>
    ${s.yes ? `<details class="card"><summary>Des pistes sur ce sujet</summary><p><b>Ce qu’il affirme.</b> ${esc(s.yes)}</p><p><b>Ce qu’on peut discuter.</b> ${esc(s.no)}</p></details>` : ''}
    ${others.length ? `<details class="card"><summary>D’autres citations à confronter</summary>${others.map(full).join('')}</details>` : ''}
    <div class="actions"><button class="primary" id="keep">Garder cette phrase</button><button id="redo">Reprendre ma phrase</button><button id="copy">Copier pour la faire relire<small>À envoyer à ton professeur, par exemple</small></button></div>`);
  $('#redo').onclick = () => linkAsk(s);
  $('#copy').onclick = () => copyText(`Sujet : « ${s.text} »${s.author ? ` (${s.author})` : ''}\nCitation : « ${q.text} » (${q.author}, ${q.work})\n${POS[lk.pos]}.\nMon analyse : ${lk.txt.trim()}`);
  $('#keep').onclick = () => {
    const id = 'lien-' + Date.now().toString(36);
    store.links[id] = { id, at: Date.now(), s: s.id, subject: s.text, q: q.id, quote: q.text, author: q.author, work: q.work, pos: lk.pos, txt: lk.txt.trim() };
    save(); lk = null;
    const done = new Set(links().filter(l => l.s === s.id).map(l => l.author)), left = [...new Set(PROG.map(p => p[0]))].filter(a => !done.has(a));
    show('Phrase gardée', `${subjCard(s)}<p>${left.length ? `Il te reste ${left.map(esc).join(' et ')} à confronter à ce sujet.` : 'Tu as mobilisé les trois auteurs sur ce sujet.'}</p>
      <div class="actions">${left.length ? '<button class="primary" id="same">Même sujet, une autre œuvre</button>' : ''}<button id="other">Un autre sujet</button><button id="h">Accueil</button></div>`);
    if (left.length) $('#same').onclick = () => { lkSel.author = left[0]; linkAsk(s); };
    $('#other').onclick = () => { const l = subjects().filter(x => x.id !== s.id); lkSel.s = ''; lkSel.author = ''; linkAsk(l[Math.random() * l.length | 0]); };
    $('#h').onclick = home;
  };
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Copié.'); } catch (e) {
    const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select();
    const ok = document.execCommand('copy'); a.remove(); toast(ok ? 'Copié.' : 'Copie impossible ici.');
  }
}
const linkHtml = l => `<p class="lbl">${POS[l.pos]}</p><p class="idea">${esc(l.txt)}</p>`;
function linkList() {
  const L = links(), by = {}; for (const l of L) (by[l.subject] = by[l.subject] || []).push(l);
  show('Mes phrases d’analyse', L.length ? Object.entries(by).map(([t, a]) => `<h2>« ${esc(t)} »</h2>${a.map(l => `<section class="card"><blockquote>« ${esc(l.quote)} »</blockquote><p class="src">${esc(l.author)}, <i>${esc(l.work)}</i></p>${linkHtml(l)}<button class="link" data-del="${l.id}">Supprimer</button></section>`).join('')}`).join('') : '<p>Aucune phrase gardée.</p>');
  on('[data-del]', b => confirmBox('Supprimer cette phrase ?', 'Supprimer', () => { delete store.links[b.dataset.del]; save(); linkList(); }));
}
