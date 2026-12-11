# diorama-cyberpunk

Ethan’s Bar est un diorama interactif réalisé avec Blender et Three.js.

Allume le diorama, puis clique sur le fourgon après son retour pour lancer une scène. Les trois animations se jouent à tour de rôle. Le son et les effets de glitch se règlent séparément.

## Lancer le projet

Avec Node.js 22.12 ou plus récent, lance les commandes suivantes à la racine du dépôt.

```sh
npm ci
npm run dev
```

## Production

`npm run build` génère le site dans `dist`. Pour le tester en local, lance `npm run preview`.

Sur Vercel, sélectionne le préréglage Vite et garde la racine du dépôt comme dossier du projet.
