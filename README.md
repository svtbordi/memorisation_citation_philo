# Citations français-philo

Application installable (téléphone, ordinateur) pour mémoriser des citations de français-philosophie, programme BCPST 2026-2027 (« Les arcanes de la création » : Platon, Zola, Woolf) et des amorces d'introduction.

- `www/` : l'application, sans étape de compilation. `verif.js` corrige mot à mot, `import.js` lit PDF, Word et photos sur l'appareil, `sujets.js` fait relier une citation à un sujet de dissertation (contrôle de forme seulement), `app.js` contient les écrans et le calendrier (FSRS, bibliothèque ts-fsrs).
- `tools/build_data.py` : les citations d'origine et leur statut (`src` contrôlée en ligne, `cours` recopiée du cours, `verif` douteuse et exclue des révisions). Lancer `npm run data` après modification.
- Tests : `npm test`.
- Mise en ligne : Settings, Pages, « Source : GitHub Actions ». Chaque envoi sur `main` republie l'application.

Les données de l'utilisateur restent sur son appareil. Seule la recherche en ligne d'un auteur envoie le texte de la citation à Wikisource et Wikiquote.

Bibliothèques incluses (`www/vendor/`) : ts-fsrs (MIT), pdf.js (Apache 2.0), tesseract.js (Apache 2.0), mammoth (BSD 2-clause).
