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
npm run build    # vérifie les types (tsc --noEmit) puis compile et minifie dans dist/
npm run format   # met en forme le TS et le CSS (Biome) et corrige ce que Stylelint sait corriger
npm run check    # vérifie la mise en forme et le lint, sans rien modifier
```

`npm install` installe aussi un hook git pre-commit (Lefthook, `lefthook.yml`) : il met en forme les fichiers indexés, les réindexe, et bloque le commit si le lint échoue.

`npm run check` et `npm run build` doivent passer avant toute pull request : la CI (`.github/workflows/ci.yml`) les lance sur chaque pull request, et la mise en ligne lance `npm run build`.

## Repères

- Les textes du site sont en français, dans `index.html`.
- Chaque envoi sur `main` publie le site sur GitHub Pages (`.github/workflows/pages.yml`) : ne pas pousser directement sur `main`.
- `.env` et `contenu/` (photos originales) ne sont pas versionnés.
