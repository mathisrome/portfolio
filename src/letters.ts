/**
 * R, O, M, E : tracés du logo ROME (mathisrome/brand-identity, `logo.svg`), recopiés tels quels.
 * Ils gardent les coordonnées du logo ; `x` est le bord gauche de la lettre.
 */
const TOP = 8
const HEIGHT = 48

/** Hauteur de capitale, dans l'unité des cadrages (voir timeline.ts). */
export const CAP = 1374
/** Une unité du logo, dans l'unité des cadrages. */
export const UNIT = CAP / HEIGHT
export const ORIGIN = TOP + HEIGHT / 2

export const LETTERS = [
  {
    x: 8,
    width: 44,
    path: 'M8 8H34A18 18 0 0 1 34 44H8V35H34A9 9 0 0 0 34 17H8ZM52 56H39.62L24.02 39.5H36.41Z',
  },
  {
    x: 64,
    width: 48,
    path: 'M88 8A24 24 0 0 1 88 56A24 24 0 0 1 88 8ZM88 17A15 15 0 0 0 88 47A15 15 0 0 0 88 17Z',
  },
  {
    x: 124,
    width: 60,
    path: 'M124 56V8H133L154 34.04L175 8H184V56H175V22.34L154 48.38L133 22.34V56Z',
  },
  {
    x: 200,
    width: 40,
    path: 'M200 8H240V17H200ZM200 27.5H234V36.5H200ZM200 47H240V56H200Z',
  },
]

/** La barre du R, seule touche de corail du logo. */
export const BAR = 'M8 23H34A3 3 0 0 1 34 29H8Z'

/** L'accent d'« Écrire » dans le menu, posé au-dessus du E sans toucher à son tracé. */
export const ACCENT = 'M214 1L222 -11H235L224 1Z'

/** Les espaces du logo : R-O, O-M, M-E. */
export const GAPS = [12, 12, 16]
