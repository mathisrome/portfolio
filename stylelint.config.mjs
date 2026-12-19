/** Règles de qualité du CSS. La mise en forme (retours à la ligne, espaces) revient à Biome : `npm run format`. */
export default {
  extends: ['stylelint-config-standard'],
  rules: {
    // Classes en kebab-case, avec modificateurs BEM : .panel--hero, .vue--talk.
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(-[a-z0-9]+)*(--[a-z0-9]+(-[a-z0-9]+)*)?$',
      {
        message: (selector) =>
          `La classe "${selector}" doit être en kebab-case (modificateur BEM accepté)`,
      },
    ],
    // La feuille est rangée par sujet (menu, scènes, page qui défile) : un sélecteur peut revenir
    // dans une autre section, et l'ordre de la cascade y est voulu.
    'no-duplicate-selectors': null,
    'no-descending-specificity': null,
    // Safari en a encore besoin.
    'property-no-vendor-prefix': [
      true,
      { ignoreProperties: ['-webkit-mask', '-webkit-text-size-adjust'] },
    ],
    // Les lignes vides relèvent du formateur, pas du linter.
    'at-rule-empty-line-before': null,
    'comment-empty-line-before': null,
    'declaration-empty-line-before': null,
    'rule-empty-line-before': null,
  },
}
