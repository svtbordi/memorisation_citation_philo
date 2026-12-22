// Parcours complet sur un téléphone simulé. node tools/smoke.cjs <dossier captures> [pdf de test...]
const { chromium } = require(process.env.PW || 'playwright-core'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const out = process.argv[2] || '/tmp', root = path.join(__dirname, '../www');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(8766);
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR' });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${n}.png` });
  const wide = async n => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement : ' + n);
  await p.goto('http://localhost:8766/'); await p.waitForSelector('[data-go=review]'); await shot('1-accueil'); await wide('accueil');
  const D = JSON.parse(fs.readFileSync(root + '/data/citations.json')).quotes;
  // révision : 6 nouvelles, la première exacte sans accents, la deuxième fausse, la troisième coupée
  await p.click('[data-go=review]');
  for (let k = 0; k < 8; k++) {
    if (await p.$('#go')) { if (!k) await shot('2-decouverte'); }
    const q = await p.evaluate(() => sess.cur);
    if (await p.$('#go')) await p.click('#go');
    let a = q.text; const w = q.text.split(' ');
    if (k === 0) a = q.text.normalize('NFD').replace(/[\u0300-\u036f,.;]/g, '');
    if (k === 1) a = [...w.slice(0, 3), 'girafe', ...w.slice(5)].join(' ');
    if (k === 2) a = [...w.slice(0, 5), '[...]', w[w.length - 1]].join(' ');
    await p.fill('#ans', a); if (k === 1) await shot('3-reponse'); await p.click('#ok');
    const cur = await p.getAttribute('[aria-current=true]', 'class');
    if (k === 1) { assert.notStrictEqual(cur, 'good'); await shot('4-correction'); } else assert.strictEqual(cur, 'good', q.id + ' ' + a);
    await wide('correction');
    if (k === 1) await p.click('.hard'); else if (k === 3) await p.click('.again'); else await p.click('[aria-current=true]');
  }
  assert((await p.textContent('#app')).includes(' sur 8')); await p.click('#h');
  assert((await p.textContent('.hero')).includes('fini'));
  // un thème
  await p.click('[data-t=theme]'); await p.selectOption('#f-theme', 'sinc'); await shot('5-choix'); await p.click('#go');
  await p.fill('#ans', 'Tant que vous ecrivé ce que vous avez envi décrire [...]\nune seule girafe mange du foin ici\nle beau est toujours bizarre\nMais sacrifier un cheveu de votre vision voila la triche la plus abjecte');
  await p.click('#ok'); await p.waitForSelector('.verdict'); await p.screenshot({ path: out + '/6-theme.png', fullPage: true });
  const tx = await p.$$eval('.verdict', e => e.map(x => x.textContent)); console.log(tx); assert(tx[0].startsWith('Exact') && tx[1].startsWith('Pas') && tx[2].includes('hors'));
  await p.click('#end'); await wide('thème'); await p.click('#btn-back'); await p.click('#btn-back');
  for (const m of ['suite', 'qsuite', 'qauteur', 'qtheme']) {
    await p.click(`[data-t=${m}]`); await p.selectOption('#f-type', ''); await p.selectOption('#f-theme', ''); await p.click('#go');
    for (let k = 0; k < 10; k++) {
      if (m === 'suite') { await p.fill('#ans', 'la nature donne'); if (!k) await shot('7-suite'); await p.click('#ok'); }
      else { assert.strictEqual(await p.$$eval('[data-k]', e => new Set(e.map(x => x.textContent)).size), 4); await p.click('[data-k="1"]'); if (!k) await shot('8-' + m); }
      await wide(m); await p.click('#nx');
    }
    await p.click('#h');
  }
  // relier une citation à un sujet
  await p.click('[data-go=link]'); await wide('sujet choix'); await p.selectOption('#k-s', { index: 13 }); await p.click('#go'); await wide('sujet');
  await p.click('#ok'); assert((await p.textContent('#toast')).includes('citation'));
  await p.fill('#ans', 'Il n’y a ni porte ni serrure ni verrou que vous puissiez metre sur la liberté de mon esprit'); await p.click('[data-pos=nuance]');
  await p.fill('#an', 'Cette citation montre que oui'); await p.click('#ok');
  assert(await p.$$eval('.checks .no', e => e.length) >= 3); await p.screenshot({ path: out + '/15-lien-faible.png', fullPage: true });
  await p.click('#redo'); assert((await p.inputValue('#ans')).startsWith('Il n’y a'));
  await p.fill('#an', 'En refusant tout verrou à son esprit, la narratrice admet que l’écrivain est situé dans une époque qui l’exclut, mais nie que cette situation décide de sa pensée.'); await shot('16-lien');
  await p.click('#ok'); assert.strictEqual(await p.$$eval('.checks .no', e => e.length), 0); assert((await p.textContent('.verdict')).startsWith('Exact')); await wide('lien corrigé'); await p.screenshot({ path: out + '/17-lien-corrige.png', fullPage: true });
  await p.click('#keep'); assert((await p.textContent('#app')).includes('Platon et Émile Zola')); await p.click('#same'); assert((await p.textContent('#app')).includes('Virginia Woolf (nuance)'));
  await p.click('#give'); await p.click('[data-pos=pour]'); await p.fill('#an', '<b>x</b>'); await p.click('#ok'); assert(!await p.$('.idea b')); await p.click('#btn-back');
  await p.click('#new'); await p.fill('#s-text', 'Peut-on créer sans se perdre ?'); await p.click('[data-th=folie]'); await wide('nouveau sujet'); await p.click('#save'); assert.strictEqual(await p.evaluate(() => subjects().length), 15);
  await p.click('#mine'); await wide('phrases'); await p.click('#btn-back'); await p.click('#btn-back');
  // ajout manuel, puis reconnu ; import
  await p.click('[data-go=add]'); await wide('ajout'); await shot('9-ajout');
  await p.fill('#q-text-0', 'Ceci est une citation de test ajoutée à la main'); await p.click('#save'); assert((await p.textContent('#toast')).includes('auteur'));
  await p.fill('#q-author-0', 'Testeur'); await p.fill('#q-work-0', 'Essai'); await p.click('[data-th="0:soi"]'); await p.click('#save');
  assert.strictEqual(await p.evaluate(() => quotes.filter(q => q.author === 'Testeur' && q.type === 'amorce').length), 1);
  for (const f of process.argv.slice(3)) {
    const t0 = Date.now(); await p.setInputFiles('#file', f); 
    await p.waitForFunction(() => document.querySelector('#raw') || /impossible/.test((document.querySelector('#prog') || {}).textContent), null, { timeout: 280000 });
    console.log(path.basename(f), (Date.now() - t0) / 1000 + ' s', (await p.textContent('#app p')).slice(0, 170));
    if (!await p.$('#raw')) throw new Error(await p.textContent('#prog'));
    fs.writeFileSync(out + '/' + path.basename(f) + '.txt', await p.inputValue('#raw')); await wide('import'); await shot('10-' + path.extname(f).slice(1)); await p.click('#btn-back');
  }
  await p.click('#btn-back'); await p.click('[data-go=lib]'); await p.selectOption('#l-st', 'verif'); await shot('11-recueil'); await wide('recueil');
  await p.click('[data-q]'); await p.click('#val'); assert(!await p.$('#val')); await p.click('#btn-back'); await p.click('#btn-back');
  await p.click('[data-go=prog]'); await p.screenshot({ path: out + '/12-progression.png', fullPage: true }); await wide('progression'); await p.click('#btn-back');
  await p.click('#btn-set'); await p.fill('#exam', '2027-04-26'); await wide('réglages'); await p.screenshot({ path: out + '/13-reglages.png', fullPage: true });
  assert(await p.evaluate(() => scheduler().parameters.maximum_interval) < 366);
  // sauvegarde : aller-retour
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exp')]); const sv = out + '/sauvegarde.json'; await dl.saveAs(sv);
  const before = await p.evaluate(() => Object.keys(store.cards).length);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.click('#btn-set'); await p.setInputFiles('#imp', sv); await p.waitForFunction(() => !document.querySelector('#toast').hidden);
  assert.strictEqual(await p.evaluate(() => Object.keys(store.cards).length), before); assert.strictEqual(await p.evaluate(() => quotes.filter(q => q.author === 'Testeur').length), 1);
  assert.strictEqual(await p.evaluate(() => links().length + Object.keys(store.subj).length), 2);
  // hors connexion
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await ctx.setOffline(true); srv.close(); srv.closeAllConnections(); await p.reload(); await p.waitForSelector('[data-t=theme]');
  await ctx.setOffline(false);
  await p.emulateMedia({ colorScheme: 'dark' }); await shot('14-sombre');
  console.log('erreurs', errs.filter(e => !/ERR_INTERNET|Failed to load/.test(e))); console.log('OK'); await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
