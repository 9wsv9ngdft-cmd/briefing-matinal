# Briefing Matinal

Application web légère et 100 % locale pensée pour un tour d'horizon rapide le temps d'un café, sur ordinateur comme sur iPhone (Safari).

## Ce qu'elle affiche
- **En-tête éphémérides** : date du jour, saint du jour (calendrier complet sur 366 jours), lever/coucher du soleil et durée du jour.
- **Météo 6 heures (hors tuile)** : température, ressenti, pluie heure par heure, conseil tenue et meilleur créneau de sortie (via **Open-Meteo**, sans clé API).
- **Ligne de pastilles cliquables** :
  - **Transports** (statut global + détail des lignes favorites dépliable, endpoint Home Assistant/PRIM optionnel).
  - **Niveau de la Seine** en temps réel via **Hub'Eau Hydrométrie** (Paris-Austerlitz ou Suresnes) + graphique d'évolution et alerte automatique en cas de crue.
  - **Qualité de l'air** (indice européen + PM2.5, PM10, NO₂, O₃ via **Open-Meteo Air Quality**).
  - **Compte à rebours** prochains jours fériés et vacances scolaires **Zone C** (API officielles `api.gouv.fr` & Éducation nationale).
- **Fil d'actualités** : rotation douce toutes les **5 secondes** (réglable 5s / 8s / manuel), pause instantanée au survol ou au toucher, filtres *Tous / Actu / Écolo* (Franceinfo, France 24, RFI, Vert, Reporterre, Le Monde Planète, Bon Pote).
- **Grille Bento** : Agenda & Rappels locaux, « Ce jour-là » (API Wikipédia), Mot rare / Mini-énigme et Podcasts du matin.
- **Ambiance** : fond **Vert Matin** doux et reposant par défaut (avec modes *Vert Forêt* et *Brume* dans les réglages).

---

## Mettre en ligne sur GitHub Pages (en 3 minutes)

1. Créez un nouveau dépôt public sur GitHub (ex. `briefing-matinal`).
2. Dézippez ce dossier et envoyez tous les fichiers dans le dépôt (via **Add file → Upload files** sur GitHub, ou en ligne de commande) :
   ```bash
   git init
   git add .
   git commit -m "Premier déploiement Briefing Matinal"
   git branch -M main
   git remote add origin https://github.com/VOTRE-PSEUDO/briefing-matinal.git
   git push -u origin main
   ```
3. Dans GitHub, ouvrez **Settings → Pages** :
   - Source : **Deploy from a branch**
   - Branch : **main** / dossier **`/ (root)`** → **Save**.
4. **Pour les flux RSS automatiques** : ouvrez l'onglet **Actions** du dépôt et activez les workflows. Le script `.github/workflows/update-feeds.yml` mettra à jour `data/feeds.json` automatiquement toutes les 2 heures (zéro erreur CORS, zéro serveur à payer).
5. **Sur iPhone (Safari)** : ouvrez votre lien `https://VOTRE-PSEUDO.github.io/briefing-matinal/`, appuyez sur **Partager → Sur l'écran d'accueil**.

---

## Tester en local sur Mac

Dans le dossier du projet, lancez simplement :

```bash
python3 server_local.py
```

Puis ouvrez `http://localhost:8080` dans Safari. Le serveur local récupère directement les flux RSS sans blocage CORS.

---

## Température du quartier (Netatmo)

Le briefing affiche la **médiane des stations Netatmo voisines** (stations publiques des particuliers, autour d'une station de référence). La carte **Radar du quartier** montre ces stations sur une mini-carte. Son curseur règle le rayon de la médiane, de 200 m à 3 km (500 m par défaut), et le choix est mémorisé. Si ces données manquent ou datent de plus de 3 h, il reprend la température Open-Meteo.

La GitHub Action calcule ces données toutes les 30 min le matin, puis toutes les 2 h, et les écrit dans `data/netatmo.json`. Il faut d'abord la configurer une fois :

1. Sur [dev.netatmo.com](https://dev.netatmo.com/), connecte-toi avec ton compte Netatmo, puis **My apps → Create** pour créer une appli (le nom et la description sont libres).
2. Dans la page de l'appli, note le **client ID** et le **client secret**. Avec le **Token generator**, coche le scope `read_station` et génère un jeton. Note le **refresh token**.
3. Netatmo change de refresh token régulièrement, et l'Action doit pouvoir enregistrer le nouveau. Crée un [jeton GitHub « fine-grained »](https://github.com/settings/personal-access-tokens/new) limité au dépôt `briefing-matinal`, avec la permission **Secrets : Read and write**.
4. Dans le dépôt, va dans **Settings → Secrets and variables → Actions → New repository secret** et ajoute :
   - `NETATMO_CLIENT_ID`
   - `NETATMO_CLIENT_SECRET`
   - `NETATMO_REFRESH_TOKEN`
   - `GH_PAT` (le jeton GitHub de l'étape 3)
   - `NETATMO_REF_STATION` (facultatif) : l'identifiant de la station qui sert de centre, au format `70:ee:50:xx:xx:xx`. Il est rangé en secret pour ne pas apparaître dans ce dépôt public. Sans lui, le centre est celui d'Issy-les-Moulineaux.

Confidentialité : `data/netatmo.json` est public, mais il ne contient ni identifiant de station ni coordonnées GPS. Il ne donne que des positions relatives au centre, arrondies à 100 m.
5. Lance l'Action à la main (**Actions → Mettre à jour les données du briefing → Run workflow**) pour vérifier.

Sans ces secrets, l'étape Netatmo est simplement ignorée.

## Direct TV

La carte « Direct TV » permet de lancer franceinfo. La première fois, le briefing demande **quelle appli ouvrir** : l'appli ou le site franceinfo, france.tv ou YouTube. La case « Se souvenir de mon choix » évite que la question revienne, et **Réglages → Direct TV** permet d'oublier ce choix. Pour ajouter une autre chaîne, complète la liste `LIVE_CHANNELS` en haut de `js/app.js`.

## Transports en temps réel (Île-de-France Mobilités)

La pastille Transports affiche les perturbations en cours sur tes lignes favorites (Réglages → Transports favoris, par ex. `M12, RER C, T2, Bus 123`). La GitHub Action récupère les messages d'info trafic de l'API PRIM et les écrit dans `data/transport.json`.

1. Crée un compte gratuit sur [prim.iledefrance-mobilites.fr](https://prim.iledefrance-mobilites.fr/).
2. Dans ton espace, génère un **jeton d'API**, puis abonne-toi à l'API **« Messages Info Trafic – requête globale »** (disruptions_bulk).
3. Ajoute le secret `PRIM_API_KEY` dans **Settings → Secrets and variables → Actions**.

Sans clé (ou si les données datent de plus de 3 h), la pastille affiche « Inconnu » au lieu d'un faux « Tout roule ».

## Vigilance Météo-France

Le bandeau d'alerte affiche la vraie vigilance Météo-France (jaune, orange ou rouge) pour aujourd'hui et demain, dans le département choisi dans les réglages (92 par défaut). Le simulateur des réglages reste disponible pour tester.

1. Crée un compte sur [portail-api.meteofrance.fr](https://portail-api.meteofrance.fr/).
2. Abonne-toi à l'API **« Données Publiques Vigilance »**.
3. Dans **Mes API → Générer un token**, choisis **OAuth2** et copie l'**Application ID** (une longue chaîne en base64).
4. Ajoute-le dans le secret `METEOFRANCE_APP_ID`. Si tu préfères une clé d'API (onglet *API Key*), mets-la plutôt dans `METEOFRANCE_API_KEY`.

## Pollens

La pastille Pollens affiche le pollen le plus présent aujourd'hui (bouleau, aulne, graminées, armoise, ambroisie, olivier). Les données viennent d'Open-Meteo (modèle européen CAMS), sans clé. En hiver, elle indique le plus souvent « Aucun ».

## Notification « franceinfo en direct »

Le bouton jaune de l'écran de la maison (Waveshare 7 pouces) envoie une notification à tous les téléphones abonnés. La toucher ouvre le direct. Aucune autre appli à installer.

- **iPhone** (iOS 16.4 ou plus) : dans Safari, **Partager → Sur l'écran d'accueil**, puis ouvrir l'icône et toucher **Activer**. La page montre ces 3 gestes.
- Code : `js/notif.js` (carte en haut de la page) et `sw.js`. L'envoi passe par le Worker du dépôt `wouaf-balades` (routes `/brief/abo` et `/brief/direct`), qui ne garde que l'abonnement, sans nom.
