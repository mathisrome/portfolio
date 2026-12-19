# CLAUDE.md

Portfolio statique : Vite, TypeScript, WebGL natif et Lenis. Le fonctionnement du site est décrit dans `README.md`.

## Règle

Avant d'ouvrir une pull request :

1. Lancer une revue du code (`/code-review`) sur les changements et corriger ce qu'elle trouve.
2. Ouvrir le site avec Playwright (`npm run dev`) et regarder les changements avec les animations normales, comme un visiteur : ne pas émuler `prefers-reduced-motion: reduce`, qui saute l'ouverture et les transitions (`reduced` dans `main.ts`). Arriver sans `#ancre` pour voir l'ouverture, puis avancer scène par scène à la molette ou au clavier.

## Commandes

```bash
npm install
npm run dev      # serveur local (port 5199 dans .claude/launch.json)
npm run build    # vérifie les types (tsc --noEmit) puis compile dans dist/
```

`npm run build` doit passer avant toute pull request : c'est aussi ce que lance la mise en ligne.

## Repères

- Les textes du site sont en français, dans `index.html`.
- Chaque envoi sur `main` publie le site sur GitHub Pages (`.github/workflows/pages.yml`) : ne pas pousser directement sur `main`.
- `.env` et `contenu/` (photos originales) ne sont pas versionnés.
