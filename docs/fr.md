# Phyn

Pilotez votre **coupure d'eau connectée Phyn** depuis Gladys : coupez l'eau de la maison, suivez le débit, la pression et la consommation du jour, et réagissez aux alertes de fuite Phyn dans vos scènes.

## Appareils pris en charge

| Produit                           | Dans Gladys                                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vanne **Phyn Plus** (PP1, PP2)    | Vanne d'eau (ouverte/fermée), mode absence, coupure automatique, alerte fuite, débit, pression, température de l'eau, consommation du jour, compteur |
| **Phyn Smart Water Sensor** (PW1) | Eau détectée, température, humidité, batterie                                                                                                        |

Le Phyn Smart Water Assistant (PC1, surveillance seule) n'est pas encore pris en charge.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Phyn** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Les appareils Phyn ne sont joignables que par le **cloud Phyn** (il n'existe pas d'API locale) : une connexion internet est nécessaire.

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Saisissez l'**e-mail** et le **mot de passe** du compte utilisé dans l'application Phyn. Les comptes avec vérification en deux étapes ne sont pas pris en charge.
3. Choisissez les **unités** : °C et bar, ou °F et psi. Les volumes sont toujours en litres (consommation du jour) et en mètres cubes (compteur), Gladys n'ayant pas d'unité gallon. Les unités s'appliquent aux appareils ajoutés ensuite.
4. Modifiez si besoin l'**intervalle de rafraîchissement** (une minute par défaut, comme l'application Phyn).
5. Enregistrez, puis cliquez sur **Tester la connexion Phyn** : le message indique combien d'appareils ont été trouvés.
6. Ouvrez l'onglet **Découverte** et ajoutez vos appareils Phyn.

L'état de connexion de l'écran Configuration passe au rouge quand Phyn refuse la connexion (e-mail ou mot de passe changé dans l'application) ou est injoignable. Chaque appareil affiche aussi un badge **cloud**, ou **injoignable** quand Phyn le signale hors ligne.

## Utilisation

- **Vanne d'eau** : `1` = ouverte (l'eau passe), `0` = fermée. La fermer coupe l'eau de toute la maison.
- **Mode absence** : Phyn devient bien plus sensible au moindre usage d'eau quand personne n'est là.
- **Coupure automatique** : Phyn ferme la vanne de lui-même s'il détecte une fuite importante.
- **Alerte fuite** : `1` tant qu'une alerte de fuite (fuite, micro-fuite, écoulement récurrent, coupure hors ligne) est ouverte dans l'application Phyn.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Alerte Phyn reçue** : une nouvelle alerte Phyn (fuite, risque de gel, pression élevée, eau détectée, batterie faible…). Filtrez par appareil et type d'alerte ; la scène reçoit `alert_type`, `message` et `device_name`.
- **Appareil Phyn en ligne/hors ligne** : un appareil a perdu sa connexion au cloud Phyn, ou l'a retrouvée (`status` : `offline` ou `online`).
- **Test de fuite Phyn terminé** : un test de fuite s'est terminé ; filtrez sur le résultat (`ok`, `warning`, `leak`).

**Actions de scène**

- **Ouvrir ou fermer la vanne Phyn** : par exemple, couper l'eau quand un détecteur de fuite d'une autre marque voit de l'eau. Sortie : `valve_open`.
- **Régler le mode absence Phyn** : l'activer quand l'alarme de la maison est armée. Sortie : `away_mode`.
- **Lancer un test de fuite Phyn** : ferme la vanne quelques minutes pour chercher une fuite cachée, idéalement la nuit. Sortie : `started`.
- **Rafraîchir Phyn maintenant** : lit tous les appareils tout de suite. Sorties : `devices`, `active_alerts`, `leaks`.

**Widget de tableau de bord**

Le widget **Vue d'ensemble de l'eau Phyn** affiche en direct le débit, la pression, la température et la consommation du jour, l'état de la vanne, les alertes ouvertes, le mode absence, la coupure automatique, le dernier test de fuite et la connexion, avec un bouton **Fermer la vanne** (ou **Ouvrir la vanne**) et un bouton **Test de fuite**. Les deux demandent une confirmation. Choisissez l'appareil dans les réglages du widget, ou laissez vide pour afficher la première vanne.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-phyn/issues).

Cette intégration n'est pas affiliée à Phyn LLC. Elle utilise la même API cloud que l'application mobile Phyn, que Phyn peut modifier sans préavis.
