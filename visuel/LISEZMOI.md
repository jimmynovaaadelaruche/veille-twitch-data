# Visuel Discord du planning (style « Session »)

Génère l'image du planning de la semaine, identique à celle du dashboard : terminal, palette Miel nocturne, police JetBrains Mono, reine pixel de l'overlay avec son doudou, images Steam des jeux.

## Installation (une fois)

Il faut Node.js 18 ou plus. Dans ce dossier :

    npm install

## Générer le visuel

1. Écrire un fichier `semaine.json` (modèle : `exemple-semaine.json`) :
   - `lundi` : le lundi de la semaine (AAAA-MM-JJ) ;
   - `lives` : un objet par live, avec `date`, `heure` (HH:MM, heure de début) et `jeu` ;
   - facultatif par live : `avec` (pseudo d'un invité, affiché « avec pseudo » après le jeu, dans la couleur de l'heure) ; `appid` (numéro Steam, plus fiable que la recherche par nom) ou `image` (chemin d'une image paysage locale) ;
   - facultatif : `repos: true` pour afficher aussi les jours sans live, `objet_reine: "miel"` au lieu du doudou.
2. Lancer :

       node planning.js semaine.json planning.png

Les lives du même jour sont regroupés dans le même panneau. Les jours sans live n'apparaissent pas. Il n'y a ni titre, ni tag, ni heure de fin.

Un jeu sans image Steam (pas sur Steam, nom introuvable) s'affiche avec ses initiales : ajouter `appid` ou `image`. Les images téléchargées sont gardées dans `cache/`.

Police : JetBrains Mono (licence SIL Open Font License).
