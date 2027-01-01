/**
 * Le parcours, en unités de temps. La page ne bouge jamais : le scroll fait avancer la scène.
 */
/** Hauteurs d'écran à défiler par unité de temps. */
export const PACE = 0.8
export const LENGTH = 19.6

/* ---------- Les étoffes ---------- */

const CLOTH = { suit: 0, satin: 1, poplin: 2, charcoal: 3 } as const

export interface ClothState {
  from: number
  to: number
  /** Ouverture des bandes verticales, de 0 à 1. */
  wipe: number
}

export const ramp = (t: number, a: number, b: number) => Math.min(Math.max((t - a) / (b - a), 0), 1)
export const smoothstep = (x: number) => x * x * (3 - 2 * x)

/** Fin du moment où le nom sert d'appui au portrait, en largeur puis en hauteur. */
export const HOLD = [2.02, 1.55] as const
/** Instant où le vide du O recouvre tout l'écran. */
export const INSIDE = 4.05
/** Le nom revient dans les bandes, après les projets. */
const OUT = [14.35, 15.1] as const
/** Le retour au veston : le nom, noir sur le sable, redevient blanc dans les mêmes bandes. */
const HOME = [18.1, 19] as const

/** Les changements d'étoffe. Axignis s'ouvre sur le sable, dans le O, et y reste pour le calcul ; l'IA est en satin noir. Pantry Stock revient au sable, son scan est sur l'anthracite, puis le parcours de Métier est sur le sable. */
const { suit, satin, poplin, charcoal } = CLOTH
const WIPES: { at: readonly [number, number]; to: number }[] = [
  { at: [0.45, 1.3], to: satin },
  { at: [INSIDE, INSIDE], to: poplin },
  { at: [7.2, 7.85], to: satin },
  { at: [10.6, 11.3], to: poplin },
  { at: [12.6, 13.35], to: charcoal },
  { at: OUT, to: poplin },
  { at: HOME, to: suit },
]

export function clothAt(t: number): ClothState {
  let from: number = suit
  for (const {
    at: [start, end],
    to,
  } of WIPES) {
    if (t < start) break
    if (t < end) return { from, to, wipe: ramp(t, start, end) }
    from = to
  }
  return { from, to: from, wipe: 0 }
}

/** À partir d'ici, le menu des projets parle de Pantry Stock. */
export const PANTRY = 10.95
/** Les projets occupent l'écran. */
export const WORK = [3.78, 14.3] as const

export const wordWipe = (t: number) => (t < INSIDE ? 1 : ramp(t, ...OUT))
/** Le sable s'ouvre en disque dans le O, à bord net : en fondu sur le noir, il virerait au gris. */
/** Part du nom redevenue blanche, entre le sable de Métier et le veston de la fin. */
export const whiteWipe = (t: number) => (t < INSIDE ? 1 : ramp(t, ...HOME))
export const counterOpen = (t: number) => smoothstep(ramp(t, 2.95, 3.4))
/** Le vide rempli, l'anneau du O passe à son tour du blanc au sable. */
export const ringTurn = (t: number) => smoothstep(ramp(t, 3.4, 3.65))
export const isLight = (t: number) =>
  (t >= WORK[0] && t < 7.5) || (t > 10.95 && t < 12.95) || (t > 14.7 && t < 18.55)

/* ---------- La lumière ---------- */

export interface Beam {
  /** Centre et demi-largeur, en px CSS. */
  x: number
  width: number
  /** 0 : lumière pleine. 1 : seul le faisceau éclaire. */
  force: number
}

/** `sweep` : position du faisceau, de 0 à 1 ; `intro` : 0 noir, 1 en place. */
export function beamAt(
  t: number,
  intro: number,
  sweep: number,
  width: number,
  tall: boolean,
): Beam {
  const settle = smoothstep(ramp(intro, 0.2, 0.9))
  const open = smoothstep(ramp(t, 0.35, 1.25))
  const close = smoothstep(ramp(t, 18.1, 19.1))
  const size = (tall ? 0.46 : 0.25) * width
  if (t < INSIDE)
    return {
      x: (-0.35 + (sweep + 0.35) * settle) * width,
      width: size * (1 + open * 2.2),
      force: 1 - open,
    }
  if (t < 18.1) return { x: (0.3 + sweep * 0.4) * width, width: width * 0.62, force: 0.45 }
  const home = smoothstep(ramp(t, LENGTH + 0.2, LENGTH + 1))
  return {
    x: sweep * width,
    width: width * 0.62 + (size - width * 0.62) * home,
    force: 0.45 * (1 - close) + home,
  }
}

/* ---------- Le cadrage du nom ---------- */

export interface Shot {
  t: number
  focus: 0 | 1 | 2 | 3 | 'word'
  /** Décalage de la cible dans le cadre, en fraction de largeur / hauteur. */
  ox: number
  oy: number
  /** Hauteur visible et largeur minimale, en unités de police. */
  h: number
  minW: number
  /** 0 : le mot entier. 1 : les lettres s'écartent hors champ. */
  apart: number
  /** Cale la lettre sur la marge des textes, à gauche ou à droite, au lieu de la centrer. */
  side?: 'left' | 'right'
  /** Largeur de la lettre, en fraction de l'écran (remplace `minW`). */
  span?: number
}

export function shots(portrait: boolean): Shot[] {
  const p = portrait
  const word = (t: number, oy: number, h = 2700): Shot => ({
    t,
    focus: 'word',
    ox: 0,
    oy,
    h,
    side: !p && h > 2700 ? 'left' : undefined,
    minW: 8700,
    apart: 0,
  })
  return [
    word(0, p ? -0.06 : -0.02),
    word(0.4, p ? -0.06 : -0.02),
    // Le nom descend et sert d'appui au portrait.
    // Sur un écran très large, il se limite en hauteur pour laisser la place au texte.
    word(1.15, p ? 0.27 : 0.3, 3700),
    word(HOLD[p ? 1 : 0], p ? 0.27 : 0.3, 3700),
    ...(p
      ? ([
          { t: 2.1, focus: 0, ox: 0, oy: -0.225, h: 4700, minW: 2150, apart: 1, side: 'left' },
          { t: 2.65, focus: 0, ox: 0, oy: -0.225, h: 4500, minW: 2050, apart: 1, side: 'left' },
        ] as Shot[])
      : []),
    { t: p ? 3.2 : 3.35, focus: 1, ox: 0, oy: 0, h: p ? 3600 : 2200, minW: 2300, apart: 1 },
    // Le vide du O est un cercle de 859 unités : l'écran entier doit y tenir, coins compris.
    { t: INSIDE, focus: 1, ox: 0, oy: 0, h: p ? 600 : 300, minW: 0, apart: 1 },
    ...((p
      ? [
          { t: 14.3, focus: 2, ox: 0, oy: -0.312, h: 10400, minW: 4800, apart: 2, side: 'left' },
          { t: 15.2, focus: 2, ox: 0, oy: -0.312, h: 10400, minW: 4800, apart: 2, side: 'left' },
          { t: 18, focus: 2, ox: 0, oy: -0.312, h: 10200, minW: 4700, apart: 2, side: 'left' },
        ]
      : ([
          {
            t: 14.3,
            focus: 2,
            ox: 0,
            oy: 0.02,
            h: 1700,
            minW: 0,
            apart: 2,
            side: 'right',
            span: 0.36,
          },
          {
            t: 15.2,
            focus: 2,
            ox: 0,
            oy: 0,
            h: 1700,
            minW: 0,
            apart: 2,
            side: 'right',
            span: 0.375,
          },
          { t: 18, focus: 2, ox: 0, oy: 0, h: 1700, minW: 0, apart: 2, side: 'right', span: 0.385 },
        ] as Shot[])) as Shot[]),
    // Pour finir, le nom monte et laisse la place à l'adresse.
    word(19, p ? -0.2 : -0.21),
    word(LENGTH, p ? -0.2 : -0.21),
    // « Revenir au début » : le nom redescend à la place qu'il a sur l'accueil.
    word(LENGTH + 1, p ? -0.06 : -0.02),
  ]
}

/* ---------- Les textes ---------- */

export interface Panel {
  id: string
  from: number
  to: number
  /** Où s'arrêter quand on y accède par un lien. */
  stop: number
  /** Réglages propres aux écrans en hauteur. */
  tall?: { from?: number; to?: number; stop?: number }
}

export const PANELS: Panel[] = [
  { id: 'accueil', from: -1, to: 0.42, stop: 0, tall: { to: 0.6 } },
  { id: 'portrait', from: 0.95, to: 2.2, stop: 2, tall: { to: 1.6, stop: 1.35 } },
  { id: 'rencontre', from: 1, to: 2.2, stop: 2, tall: { from: 2, to: 2.42, stop: 2.3 } },
  { id: 'ouvrages', from: WORK[0], to: 5.7, stop: 5 },
  { id: 'calcul', from: 6.35, to: 7.3, stop: 6.8 },
  { id: 'chaine', from: 7.75, to: 10.6, stop: 8 },
  { id: 'pantry-stock', from: 11.25, to: 12.55, stop: 11.9 },
  { id: 'scan', from: 13.25, to: WORK[1], stop: 13.7 },
  { id: 'metier', from: 15, to: 18.1, stop: 15.3 },
  { id: 'ecrire', from: 18.85, to: LENGTH + 0.05, stop: LENGTH },
]

/** Le parcours de Mathis, du poste actuel à l'école. */
const JOBS = [14.9, 16.3]
/** En hauteur, les périodes s'ouvrent une par une : deux à la fois ne tiendraient pas à 17 px. */
const JOBS_TALL = [14.9, 15.7, 16.5, 17.3]
export const jobsAt = (tall: boolean) => (tall ? JOBS_TALL : JOBS)
/** Les étapes de la chaîne IA d'Axignis, du besoin à la livraison. */
export const PHASES = [7.75, 8.6, 9.3, 10]

/** Où la scène se pose dans une étape de la chaîne IA, ou dans une période du parcours. */
export const phaseRest = (i: number) => PHASES[i] + 0.25
export const jobRest = (i: number, tall: boolean) => jobsAt(tall)[i] + 0.4

/** Les points de repos : quand on lâche la molette, la scène rejoint le suivant. */
export const rests = (tall: boolean) => [
  0,
  ...(tall ? [1.35, 2.3] : [2]),
  5,
  6.8,
  ...PHASES.map((_, i) => phaseRest(i)),
  11.9,
  13.7,
  ...jobsAt(tall).map((_, i) => jobRest(i, tall)),
  LENGTH,
]

/** Le début de chaque chapitre. */
export const CHAPTERS = [
  ['rencontre', 0.9],
  ['ouvrages', 2.95],
  ['metier', 14.7],
  ['ecrire', 18.5],
] as const
export const chapterAt = (t: number) => CHAPTERS.findLast(([, from]) => t >= from)?.[0] ?? ''
