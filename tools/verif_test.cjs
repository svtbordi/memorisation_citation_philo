const V = require('../www/verif.js'), assert = require('assert');
const D = JSON.parse(require('fs').readFileSync(__dirname + '/../www/data/citations.json'));
const lex = new Set(D.quotes.flatMap(q => V.words(q.text).map(w => w.key)));
const c = (a, b) => V.check(a, b, lex);
let n = 0; const t = (name, v) => { n++; if (!v) { console.error('ÉCHEC', name); process.exitCode = 1; } };
for (const q of D.quotes) {
  t('identique ' + q.id, c(q.text, q.text).valid);
  t('sans accents ni ponctuation ' + q.id, c(V.words(q.text).map(w => w.pre + ' ' + w.key).join(' '), q.text).valid);
  t('retrouvée ' + q.id, V.best(q.text, D.quotes, lex).q.id === q.id);
  const w = V.words(q.text).map(x => x.raw);
  if (w.length > 9) {
    const cutQ = [...w.slice(0, 4), '[...]', ...w.slice(-3)].join(' ');
    const r = c(cutQ, q.text); t('coupée ' + q.id, r.perfect && r.cut === V.words(q.text).length - 7);
    t('mot oublié sans [...] ' + q.id, !c([...w.slice(0, 4), ...w.slice(6)].join(' '), q.text).perfect);
  }
  t('mot faux ' + q.id, !c([...w.slice(0, -1), 'girafe'].join(' '), q.text).perfect);
}
const f = 'Le jour venait où une seule carotte originale serait grosse d’une révolution.';
t('orthographe', c('le jour venai ou une seul carote originalle serais grosse dune revolution', f).score > .85);
t('orthographe valide', c("le jour venai ou une seul carote originalle serait grosse d'une revolucion", f).valid);
t('sens inversé', !c('Le jour venait où une seule carotte banale serait grosse d’une révolution', f).perfect);
t('trop coupée', c('[...] révolution', f).tooCut);
t('dictée', c('le jour venait trois petits points entre crochets serait grosse d une révolution', f).valid);
t('coupe début et fin', c('[…] une seule carotte originale serait […]', f).valid);
t('négation perdue', !c('La vie imite l’art bien plus que l’art imite la vie', 'La vie imite l’art bien plus que l’art n’imite la vie').perfect);
t('vide', c('', f).score === 0);
t('art/vie', !c('La vie imite la vie bien plus que l’art n’imite la vie', 'La vie imite l’art bien plus que l’art n’imite la vie').perfect);
console.log(n + ' vérifications');
