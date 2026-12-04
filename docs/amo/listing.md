# Fiche AMO

Texte à coller dans le Developer Hub (addons.mozilla.org) pour la version listée.

## Nom

Vue compacte pour Kiosque Famille

## Résumé (250 caractères max)

Affiche le planning des réservations Kiosque Famille de Villers-lès-Nancy en vue mois
compacte : une ligne par enfant, une colonne par jour, toutes les activités sur une page.
Extension non officielle.

## Description

Pour les familles qui utilisent le portail Kiosque Famille de Villers-lès-Nancy.

Sur la page « Visualiser mes réservations », l'extension remplace le calendrier du site
par une vue mois compacte :

- une ligne par enfant, une colonne par jour, la date en tête de chaque colonne ;
- toutes les activités du mois sur la même page (cantine, accueil du soir…) ;
- impression de la semaine, du mois ou de toute l'année scolaire, sur une feuille A4 ;
- une vue plus claire pour cocher et décocher les jours en modification ;
- sur téléphone (Firefox pour Android), les semaines s'empilent pour rester lisibles.

Le bouton « Voir l'original » ramène à tout moment l'affichage du site.

L'extension ne collecte et n'envoie aucune donnée. Elle ne s'active que sur
villerslesnancy.kiosquefamille.fr et ne parle qu'à ce site, avec ta session.

Extension non officielle, sans lien avec l'éditeur de Kiosque Famille ni avec la mairie.
Code source : https://github.com/guilbill/kiosque-plugin

## Réglages

- Catégorie : Other
- Licence : MIT
- Politique de confidentialité : aucune (rien n'est collecté)
- Site / support : https://github.com/guilbill/kiosque-plugin/issues
- Capture : `docs/amo/screenshot-vue-mois.png`

## Notes pour la relecture

The extension only runs on villerslesnancy.kiosquefamille.fr/kiosque/moncompte/*, a
logged-in parent portal. It reads the reservation calendar from the page and re-renders
it. To show the other activities it POSTs the page's own form back to the same site.
No minification, no build step: the zip holds the source as is.
