# CLAUDE.md

Portfolio statique : Vite, TypeScript, WebGL natif et Lenis. Le fonctionnement du site est décrit dans `README.md`.

## Règle

Avant d'ouvrir une pull request :

1. Lancer une revue du code (`/code-review`) sur les changements et corriger ce qu'elle trouve.
2. Ouvrir le site avec Playwright (`npm run dev`) et regarder les changements avec les animations normales, comme un visiteur : ne pas émuler `prefers-reduced-motion: reduce`, qui saute l'ouverture et les transitions (`reduced` dans `main.ts`). Arriver sans `#ancre` pour voir l'ouverture, puis avancer scène par scène à la molette ou au clavier.

Cet ordre compte : la revue d'abord, la vérification visuelle ensuite, puisqu'une correction peut changer l'affichage.

### Où se fait la vérification visuelle

- **Mac de l'utilisateur joignable** : la vérification visuelle se fait sur le Mac, qui a une vraie carte graphique (Apple M4 Pro, rendu Metal). Une session cloud fait tout le reste elle-même : code, `/code-review`, corrections, commits, PR. Au moment de vérifier, elle pousse sa branche, puis lance sur le Mac une session locale dans ce dépôt. Cette session travaille dans un worktree, pour ne pas toucher au checkout de l'utilisateur ; elle vérifie, renvoie ce qu'elle a vu avec ses captures, puis arrête le serveur. La session cloud corrige ensuite elle-même, refait vérifier de la même façon si besoin, puis ouvre la PR. Une session qui tourne déjà sur le Mac fait la vérification elle-même.
- **Mac pas joignable** : la session cloud fait tout elle-même dans le cloud, vérification comprise. Elle n'attend pas le Mac et ne bloque pas. Le cloud n'a pas de carte graphique, donc l'étoffe (`src/cloth.ts`) ne s'y lance pas et la page garde un fond uni : la session le dit dans son compte rendu et dans la PR, et ne conclut pas sur ce qu'elle n'a pas pu voir.

### Comment se fait la vérification, quelle que soit la machine

- Playwright est installé hors du projet, dans un dossier temporaire (`npm install playwright`, puis `npx playwright install chromium`), jamais dans `package.json`.
- Serveur : `npm run dev -- --port 5199 --strictPort`, comme dans `.claude/launch.json`.
- Toujours `reducedMotion: 'no-preference'` dans le contexte Playwright. Sur le Mac, lancer Chromium avec `--use-angle=metal --ignore-gpu-blocklist`.
- Deux tailles d'écran : bureau 1440×900 et iPhone 13 (`devices['iPhone 13']`).
- Attendre environ 3 s après chaque défilement avant une capture : les révélations de texte prennent plus d'une seconde, et un texte découpé est un état d'animation, pas un bug.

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
