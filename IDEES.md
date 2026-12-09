# Idées

> ✅ Les idées 1 et 2 sont codées depuis le 9 décembre 2026. La mise en place de Netatmo est décrite dans le README.

## 1. Capteurs météo Netatmo du quartier ✅

- **Quoi** : afficher la température (et éventuellement l'humidité, la pluie et le vent) mesurée par les stations Netatmo des particuliers autour d'Issy-les-Moulineaux. C'est plus local que la prévision Open-Meteo.
- **Source** : API Netatmo, endpoint `GET https://api.netatmo.com/api/getpublicdata`, avec une zone GPS (`lat_ne`, `lon_ne`, `lat_sw`, `lon_sw`) et éventuellement `required_data=temperature`.
- **Calcul** : prendre directement la **médiane des stations voisines**, dans une petite zone centrée sur la station `xx:xx:xx:xx:xx:xx` ([voir sur la carte Netatmo](https://weathermap.netatmo.com/?stationid=xx:xx:xx:xx:xx:xx)), qui sert seulement de point de repère pour la zone. Si aucune station ne répond, on se rabat sur Open-Meteo.
- **Accès** : l'API est gratuite, mais pas anonyme. Il faut créer une appli sur dev.netatmo.com (avec un compte Netatmo) et appeler l'API avec un jeton OAuth. Ce jeton expire au bout de quelques heures et se renouvelle avec un « refresh token ».
- **Piste technique** : ne pas mettre le jeton dans la page, car elle est publique. Faire comme pour les flux RSS : la GitHub Action interroge Netatmo (jeton rangé dans les *Secrets* du dépôt) et écrit `data/netatmo.json`, que la page lit. L'affichage pourrait prendre la forme d'une pastille « 🌡️ Quartier ».
- **À vérifier** : la taille de zone idéale, le nombre de stations disponibles, les limites d'appels et la rotation du refresh token.

## 2. Lancer franceinfo TV (le direct) ✅

- **Quoi** : un bouton « 📺 franceinfo en direct » dans le briefing.
- **Piste simple** : un lien vers le direct sur francetvinfo.fr (« Direct TV »). Sur iPhone, il pourra ouvrir l'appli franceinfo si elle est installée.
- **Piste avancée** (à étudier) : lire le direct directement dans la page. C'est moins sûr, car le flux peut être protégé ou bloqué hors du site officiel.
- **Choix de l'application** : quand on touche « Regarder franceinfo » (ou une autre chaîne ou un autre contenu ajouté plus tard), le briefing ne choisit pas lui-même. Il **demande quelle application ouvrir**, avec une petite liste comme l'appli franceinfo, l'appli france.tv ou le site dans Safari. On pourrait proposer « Se souvenir de mon choix », modifiable ensuite dans les réglages.
- **À vérifier** : quelles applications iOS acceptent d'être ouvertes directement sur le direct, et par quel lien.

## 3. Lot du 9 décembre 2026 ✅

- Cartes qui dépassaient sur iPhone : corrigé.
- Transports en temps réel (API PRIM d'Île-de-France Mobilités) : codé, il reste à ajouter la clé `PRIM_API_KEY`.
- Vraie vigilance Météo-France : codée, il reste à ajouter le secret `METEOFRANCE_APP_ID`.
- Pollens du jour (Open-Meteo) : codé.
- Écouter mon briefing (lecture à voix haute) : écarté pour l'instant.
