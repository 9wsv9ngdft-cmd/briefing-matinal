# Idées à ajouter (pas encore codées)

## 1. Capteurs météo Netatmo du quartier

- **Quoi** : afficher la température (et éventuellement l'humidité, la pluie et le vent) mesurée par les stations Netatmo des particuliers autour d'Issy-les-Moulineaux. C'est plus local que la prévision Open-Meteo.
- **Source** : API Netatmo, endpoint `GET https://api.netatmo.com/api/getpublicdata`, avec une zone GPS (`lat_ne`, `lon_ne`, `lat_sw`, `lon_sw`) et éventuellement `required_data=temperature`.
- **Station de référence** : `xx:xx:xx:xx:xx:xx` ([voir sur la carte Netatmo](https://weathermap.netatmo.com/?stationid=xx:xx:xx:xx:xx:xx)). Dans la réponse de `getpublicdata`, chaque station porte son identifiant dans le champ `_id`. On interroge une petite zone autour d'elle et on garde celle-ci. Si elle ne répond pas, on se rabat sur la médiane des stations voisines, puis sur Open-Meteo.
- **Accès** : l'API est gratuite, mais pas anonyme. Il faut créer une appli sur dev.netatmo.com (avec un compte Netatmo) et appeler l'API avec un jeton OAuth. Ce jeton expire au bout de quelques heures et se renouvelle avec un « refresh token ».
- **Piste technique** : ne pas mettre le jeton dans la page, car elle est publique. Faire comme pour les flux RSS : la GitHub Action interroge Netatmo (jeton rangé dans les *Secrets* du dépôt) et écrit `data/netatmo.json`, que la page lit. L'affichage pourrait être une médiane des stations de la zone, sous forme de pastille « 🌡️ Quartier ».
- **À vérifier** : la taille de zone idéale, le nombre de stations disponibles, les limites d'appels et la rotation du refresh token.

## 2. Lancer franceinfo TV (le direct)

- **Quoi** : un bouton « 📺 franceinfo en direct » dans le briefing.
- **Piste simple** : un lien vers le direct sur francetvinfo.fr (« Direct TV »). Sur iPhone, il pourra ouvrir l'appli franceinfo si elle est installée.
- **Piste avancée** (à étudier) : lire le direct directement dans la page. C'est moins sûr, car le flux peut être protégé ou bloqué hors du site officiel.
