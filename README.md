# portfolio

Portfolio de Mathis Rome, développeur Symfony. Vite, TypeScript, WebGL natif et Lenis ; le site compilé est statique.

```bash
npm install
npm run dev
npm run build    # compile et minifie le CSS et le JS dans dist/
npm run format   # met en forme le code (Biome) et corrige le CSS (Stylelint)
npm run check    # vérifie mise en forme et lint, comme la CI
```

Biome met en forme le TS et le CSS et lint le TS ; Stylelint lint le CSS. Les sources restent lisibles : c'est Vite qui minifie au build. Avant chaque commit, un hook (Lefthook, installé par `npm install`) fait la même chose sur les fichiers indexés.

## Comment ça marche

La page ne défile pas : `.stage` est fixe et le scroll fait avancer un temps `t`. Un geste (molette, trackpad, doigt ou clavier) avance d'une seule scène, quelle que soit sa force : `step`, dans `main.ts`, va au point de repos voisin (`rests`, dans `timeline.ts`).

- `src/timeline.ts` : tout le parcours (étoffes, cadrages du nom, textes, étapes des projets).
- `src/cloth.ts` : le shader des étoffes (veston rayé, satin, popeline, chevron anthracite) et de son faisceau. Sans carte graphique (WebGL calculé par le processeur, comme dans l'outil de PageSpeed), le shader n'est pas lancé et la page garde un fond uni.
- `src/word.ts` : ROME, tracés vectoriels, l'ouverture et l'écran de passage affiché à chaque clic du menu.
- `src/letters.ts` : les tracés du logo ROME, recopiés tels quels.
- `src/tokens.css`, `src/logo-inverse.svg` et `public/favicon.svg` : copiés de `mathisrome/brand-identity`, qui fait foi. `public/apple-touch-icon.png`, `public/vignette.jpg` et `public/partage.jpg` en sont tirés.
- Le thème clair de ces tokens (`data-theme="light"`) est posé par `main.ts` sur les scènes claires, dont le fond est le sable.
- `index.html` : tous les textes.

## À compléter

- `public/portrait.webp` : portrait détouré en noir et blanc, à remplacer pour changer de photo.
- `public/axignis.webp`, `public/pantry-scan.webp`, `public/pantry-liste.webp` : captures des applications, en gris, prises sur des copies locales avec des données fictives.
- Chaque image a des versions réduites (`portrait-640.webp`…), listées dans son `srcset` dans `index.html` : le navigateur prend la plus petite qui suffit à l'écran. Après avoir changé une image, les refaire :

  ```bash
  cd public && for w in 640 960 1280; do cwebp -q 82 -m 6 -resize $w 0 portrait.webp -o portrait-$w.webp; done
  ```

  Largeurs : portrait 640, 960, 1280 ; axignis 1000, 1400 ; axignis-mobile 680 ; pantry-scan et pantry-liste 400, 560.
- Autres projets.

## Mise en ligne

Chaque envoi sur `main` publie le site sur GitHub Pages (`.github/workflows/pages.yml`).

L'adresse publique du site (`VITE_SITE_URL`) est indiquée dans ce fichier, et dans `.env` pour un build local : LinkedIn et les messageries en ont besoin pour afficher l'image de partage (`public/partage.jpg`).

Sur un écran trop bas pour une scène (téléphone à l'horizontale, fort zoom), ou quand le visiteur impose ses propres espacements de texte (RGAA 10.12, `spaced` dans `main.ts`), le site devient une page qui défile : classe `is-doc`, fonction `flatten` dans `main.ts`.
