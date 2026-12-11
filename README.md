# diorama-cyberpunk

Ethan’s Bar est un diorama interactif réalisé avec Blender et Three.js.

Allume le diorama. Après chaque retour, le fourgon flotte cinq secondes puis repart pour lancer la scène suivante. Clique dessus pour le faire repartir plus tôt. Les trois animations se jouent à tour de rôle. Le son et les effets de glitch se règlent séparément.

## Réglages

Modifie [src/config.js](src/config.js) puis recharge la page. Les volumes vont de 0 à 1 et les délais sont en secondes. Par exemple, `fourgon.stationnaire` règle l’attente avant chaque départ automatique. Pour accélérer uniquement la course, augmente `vitesse.motos`.

## Lancer le projet

Avec Node.js 22.12 ou plus récent, lance les commandes suivantes à la racine du dépôt.

```sh
npm ci
npm run dev
```

## Production

`npm run build` génère le site dans `dist`. Pour le tester en local, lance `npm run preview`.

Sur Vercel, sélectionne le préréglage Vite et garde la racine du dépôt comme dossier du projet.
