# veille-twitch-data

Données publiques pour le dashboard « Veille jeux Twitch – JimmyNovaaa », collectées automatiquement par GitHub Actions.

- `jeux.txt` : jeux suivis (nom exact de la catégorie Twitch).
- `data/mensuel.json` : le 1er du mois, moyennes Twitch sur 30 jours des jeux suivis et des meilleures ventes Steam par tag (API publique TwitchTracker), et stats de la chaîne.
- `data/sorties.json` : le 1er et le 15, sorties Steam attendues dans les familles suivies, au format du dashboard.

Lancer à la main : onglet **Actions** → « Collecte des données » → **Run workflow**.
