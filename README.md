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
