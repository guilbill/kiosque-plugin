# Vue compacte pour Kiosque Famille

Extension Firefox (et Chrome) pour le portail Kiosque Famille de Villers-lès-Nancy.
Elle remplace le planning des réservations par une vue mois compacte : une ligne par
enfant, une colonne par jour, toutes les activités sur la même page, et une
impression à la semaine, au mois ou sur l'année scolaire. Sur téléphone (Firefox pour
Android), les semaines s'empilent l'une sous l'autre.

Extension non officielle, sans lien avec l'éditeur de Kiosque Famille ni avec la mairie.

## Vie privée

L'extension ne collecte et n'envoie aucune donnée. Elle tourne uniquement sur les pages
`https://villerslesnancy.kiosquefamille.fr/kiosque/moncompte/*` et ne fait des
requêtes qu'à ce même site, avec ta session, pour charger les autres activités du mois.
Elle ne retient dans le navigateur que tes préférences d'affichage.

## Développement

```bash
npm install
npm test
npm run build   # crée dist/kiosque-famille.zip
```

Les pages de `test/fixtures/` sont de vraies pages du site, anonymisées.

## Licence

MIT
