import Lenis from 'lenis'
import '@fontsource-variable/hanken-grotesk/index.css'
import { Cloth } from './cloth'
import { ACCENT, BAR, LETTERS } from './letters'
import {
  beamAt,
  CHAPTERS,
  chapterAt,
  clothAt,
  INSIDE,
  isLight,
  jobRest,
  jobsAt,
  LENGTH,
  PACE,
  PANELS,
  PANTRY,
  phaseRest,
  PHASES,
  ramp,
  rests,
  smoothstep,
  WORK,
} from './timeline'
import { Word } from './word'

// Safari lance parfois ce script avant la feuille de style : mesurer la scène trop tôt étirerait le nom.
const stage = document.querySelector('.stage')!
const styled = () => getComputedStyle(stage).position === 'fixed'
while (!styled()) await new Promise((next) => setTimeout(next, 16))

const INTRO = 2500

const root = document.documentElement
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const hover = matchMedia('(hover: hover)')
/* Téléphone à l'horizontale ou fort zoom : trop bas pour une scène fixe, le site devient une page qui défile. */
const low = matchMedia(
  '(max-height: 500px), (max-height: 635px) and (max-aspect-ratio: 9/10), (max-width: 350px) and (max-aspect-ratio: 9/10)',
)
/* Un visiteur peut aérer le texte (feuille de style, extension) : il ne tiendrait plus dans une scène fixe. */
const gauge = document.createElement('div')
gauge.className = 'gauge'
gauge.setAttribute('aria-hidden', 'true')
gauge.innerHTML = '<p>a a</p>'
document.body.append(gauge)
const spaced = () => {
  const s = getComputedStyle(gauge.firstElementChild!)
  return (
    // Firefox arrondit les interlignes : on ne compare pas au pixel près.
    parseFloat(s.lineHeight) > parseFloat(s.fontSize) * 1.05 ||
    [s.letterSpacing, s.wordSpacing, s.marginBottom].some((v) => parseFloat(v) > 0)
  )
}
let flat = false
const placed = (tall: boolean) =>
  PANELS.map((p) => ({ ...p, ...(tall ? p.tall : {}), el: document.getElementById(p.id)! }))
let panels = placed(false)
const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-chapter], [data-work]')]
const meet = document.getElementById('rencontre')!
const portrait = document.getElementById('portrait')!
const sides = [...document.querySelectorAll<HTMLAnchorElement>('[data-side]')]
/** Les suites d'étapes : le scroll en éclaire une à la fois. */
const sequences = (['phase', 'job'] as const).map((name) => ({
  name,
  items: [...document.querySelectorAll<HTMLElement>(`[data-${name}]`)].map((el) => ({
    el,
    rank: Number(el.dataset[name]),
    toggle: el.querySelector('h3 > button'),
    step: el.querySelector(':scope > button'),
  })),
}))

const word = new Word(document.querySelector<HTMLCanvasElement>('#nom')!)
const veil = document.querySelector<HTMLCanvasElement>('#passage')!
const veilWord = new Word(veil)
const shade = document.querySelector<HTMLCanvasElement>('#etoffe')!
shade.style.opacity = '0'
let cloth: Cloth | null = null
try {
  cloth = new Cloth(shade)
} catch {
  // Sans WebGL, ou sans carte graphique pour le faire tourner, le fond uni de .stage prend le relais.
  shade.remove()
}

root.style.setProperty('--length', String(LENGTH * PACE))

/* Un geste = une scène, quelle que soit sa force. Rien d'autre ne fait défiler la page. */
let anchor = 0
/** Le trajet en cours, en temps de scène. La page n'est défilée qu'à l'arrivée : le faire à chaque image coûte cher à Safari. */
let flight: {
  from: number
  to: number
  at: number
  start: number
  duration: number
  easing: (x: number) => number
} | null = null
function travel(to: number, seconds: number, easing = easeOut) {
  const from = time()
  flight = { from, to, at: from, start: performance.now(), duration: seconds * 1000, easing }
}
function jump(to: number) {
  flight = null
  lenis.scrollTo(scrollFor(to), { immediate: true })
}
const easeOut = (x: number) => 1 - (1 - x) ** 3
/** Pose ou retire un attribut. (toggleAttribute écrirait aria-current="", qu'ARIA lit comme faux.) */
const setAttr = (el: Element, name: string, value: string | null) =>
  value === null ? el.removeAttribute(name) : el.setAttribute(name, value)
/** Le point le plus proche de t. */
const nearest = (points: number[], t: number) =>
  points.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a))
/** Tant que la scène se met en place, aucun geste ne compte. */
let lockedUntil = 0

/** Un geste net reçu pendant une transition n'est pas perdu : il est joué juste après, une seule fois. */
let waiting = 0
/** La traversée du O est en cours : insister l'accélère, sans jamais dépasser la scène où elle mène. */
let crossing = 0
/** Dès que la scène est presque en place, un geste en attente peut partir. */
let readyAt = 0

/** D'où part le passage en cours, et depuis quand : un geste inverse y ramène. */
let origin = 0
let started = 0

function glide(target: number) {
  expected = null
  const from = time()
  origin = anchor
  started = performance.now()
  anchor = target
  waiting = 0
  const slow = through(from, target)
  const duration = slow ? 1.8 : Math.min(0.9 + Math.abs(target - from) * 0.42, 1.9)
  // La traversée du O mène au projet principal : aucun geste ne peut la dépasser avant que la scène soit posée.
  lockedUntil = performance.now() + duration * (slow ? 1050 : 850)
  readyAt = performance.now() + duration * (slow ? 850 : 520)
  if (reduced.matches) {
    // Mouvement réduit : toujours un geste par scène, mais sans trajet.
    lockedUntil = performance.now() + 400
    jump(target)
    return
  }
  crossing = slow ? lockedUntil : 0
  travel(target, duration, slow ?? easeOut)
}

/** La traversée du O se savoure : la caméra ralentit au moment d'entrer dans la lettre. */
function through(from: number, to: number) {
  const O = INSIDE - 0.55
  if (Math.min(from, to) > O - 0.5 || Math.max(from, to) < O + 0.5 || Math.abs(to - from) > 5.1)
    return null
  // Temps cumulé pour atteindre chaque point du trajet : plus long dans la chute, bref une fois l'écran couvert.
  const fall = INSIDE - 0.35
  const spent = [0]
  for (let i = 1; i <= 200; i++) {
    const t = from + ((to - from) * i) / 200
    spent.push(
      spent[i - 1] + (t > INSIDE ? 0.1 : 0.4 + 2.4 * Math.exp(-(((t - fall) / 0.42) ** 2))),
    )
  }
  return (x: number) => {
    // Le départ est franc : le nom bouge dès le geste.
    const aim =
      (0.4 * Math.min(x, 1) + 0.6 * (0.5 - Math.cos(Math.PI * Math.min(x, 1)) / 2)) * spent[200]
    const i = Math.max(
      spent.findIndex((c) => c >= aim),
      1,
    )
    return Math.min((i - 1 + (aim - spent[i - 1]) / (spent[i] - spent[i - 1])) / 200, 1)
  }
}

/** La scène où l'on est, ou celle où l'on va. */
const destination = () => panels.findLast((p) => p.stop <= anchor + 0.01)

/** L'adresse suit la scène : le bouton Précédent et un lien copié ramènent là où l'on était. */
function remember() {
  const id = destination()?.id ?? 'accueil'
  history.replaceState(null, '', id === 'accueil' ? location.pathname + location.search : `#${id}`)
}

function step(direction: number) {
  expected = null
  if (rewind !== null) return false
  if (performance.now() < lockedUntil) {
    // Un geste inverse annule le passage. Le premier instant ne compte pas : un doigt hésite, un trackpad rebondit.
    const heading = Math.sign(anchor - origin)
    if (
      !passage &&
      !reduced.matches &&
      heading &&
      direction === -heading &&
      performance.now() > started + 250
    ) {
      anchor = origin
      waiting = 0
      crossing = 0
      lockedUntil = performance.now() + 900
      readyAt = performance.now() + 700
      travel(anchor, 1)
      remember()
      return true
    }
    if (!passage && performance.now() < crossing) {
      // Accélérer ne doit jamais rallonger ce qu'il reste de trajet.
      const rest = Math.min(1, Math.max(0.5, (crossing - performance.now()) / 1050))
      crossing = 0
      lockedUntil = performance.now() + rest * 1200
      // Un geste de plus vaut pour la suite, une fois le projet principal posé un instant.
      readyAt = performance.now() + rest * 1000 + 700
      travel(anchor, rest)
    } else if (!passage && !reduced.matches) waiting = direction
    return false
  }
  // La recherche du navigateur, ou un lecteur d'écran, a pu déplacer la page : on repart de ce qui est affiché.
  if (!flight && Math.abs(time() - anchor) > 0.3) anchor = time()
  const points = rests(tall)
  const next =
    direction > 0
      ? points.find((p) => p > anchor + 0.05)
      : points.findLast((p) => p < anchor - 0.05)
  if (next === undefined) return false
  glide(next)
  remember()
  return true
}

/* À la molette et au trackpad, l'élan continue bien après le geste : on l'ignore jusqu'au geste suivant. */
let lastWheel = 0
let pushed = 0
let spent = false
let recent: number[] = []
let peak = 0
let floor = Infinity
function onScroll({ deltaY, event }: { deltaY: number; event: Event }) {
  if (flat || menu.open || event.type !== 'wheel') return false
  // Ctrl + molette, ou pincement au trackpad : c'est un zoom, pas un défilement.
  if ((event as WheelEvent).ctrlKey) return false
  event.preventDefault()
  if (!deltaY) return false
  const now = performance.now()
  // Un cran de molette bien détaché pendant la transition : on le garde pour la suite.
  if (spent && now < lockedUntil && now - lastWheel > 300 && Math.abs(deltaY) > 40) {
    lastWheel = now
    step(Math.sign(deltaY))
    return false
  }
  // Après un changement de scène, un simple trou dans l'élan (machine chargée) ne vaut pas un nouveau geste.
  if (now - lastWheel > (spent ? 450 : 160) || Math.sign(deltaY) !== Math.sign(pushed || deltaY)) {
    spent = false
    pushed = 0
    recent = []
  }
  lastWheel = now
  recent = [...recent.slice(-4), Math.abs(deltaY)]
  const force = recent.reduce((a, b) => a + b, 0) / recent.length
  if (spent) {
    peak = Math.max(peak, force)
    floor = Math.min(floor, force)
    // Nouveau geste pendant l'élan : la force remonte nettement. Molette tenue : elle ne faiblit jamais.
    if (now < lockedUntil || (force < floor * 1.9 + 12 && force < peak * 0.95)) return false
    spent = false
    pushed = 0
  }
  pushed += deltaY
  if (Math.abs(pushed) > 12 && step(Math.sign(pushed))) {
    spent = true
    peak = force
    floor = Infinity
  }
  return false
}

// Au doigt : la page ne suit pas l'élan du système, un balayage appelle la scène voisine.
let touch: { x: number; y: number } | null = null
addEventListener(
  'touchstart',
  (e) =>
    (touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null),
  { passive: true },
)
addEventListener(
  'touchmove',
  (e) => {
    if (flat || menu.open || !touch || e.touches.length !== 1) return
    const dy = touch.y - e.touches[0].clientY
    if (Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(touch.x - e.touches[0].clientX)) return
    touch = null
    step(Math.sign(dy))
  },
  { passive: true },
)

/* Menu ouvert, la scène ne bouge pas, même si le focus est retombé hors du menu. */
addEventListener('keydown', (e) => {
  if (flat || menu.open || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === ' ' && (e.target as Element).closest('a, button')) return
  const direction = {
    ArrowDown: 1,
    PageDown: 1,
    ' ': e.shiftKey ? -1 : 1,
    ArrowUp: -1,
    PageUp: -1,
  }[e.key]
  if (direction) step(direction)
  else if (e.key === 'Home' || e.key === 'End') {
    goTo(e.key === 'Home' ? 'accueil' : 'ecrire')
    remember()
  } else return
  e.preventDefault()
})

const lenis = new Lenis({ virtualScroll: onScroll })
root.classList.add('is-stepped')

const range = () => root.scrollHeight - innerHeight
const time = () => flight?.at ?? (range() > 0 ? (scrollY / range()) * LENGTH : 0)
/** La position de défilement qui affiche l'instant t : l'inverse de time(). */
const scrollFor = (t: number) => (t / LENGTH) * range()

/** Le rang de la scène affichée. Le portrait et la rencontre n'en font qu'une. */
const sceneAt = (t: number) => {
  const scenes = panels.filter((p) => p.id !== 'portrait')
  return Math.max(scenes.filter((p) => p.from <= t + 0.05).length, 1)
}

/* « Revenir au début » : la fin et l'accueil montrent le même nom sur le même costume.
   Pas d'écran de passage : les textes s'effacent, le nom reprend sa place, et la page est en haut. */
const REWIND = 1100
let rewind: number | null = null
function restart() {
  expected = null
  if (reduced.matches || passage || time() < LENGTH - 0.05) return goTo('accueil', { menu: true })
  rewind = 0
  anchor = 0
  waiting = 0
  lockedUntil = performance.now() + REWIND + 150
  readyAt = performance.now() + REWIND
}

/* Au défilement, on voyage de scène en scène. Depuis le menu, ou pour un lien lointain, rembobiner tout le site serait illisible :
   un rideau noir tombe, le nom s'y écrit et s'éclaire, puis le rideau remonte sur la scène demandée. */
const PASSAGE = {
  close: [0, 280],
  jump: 300,
  write: [280, 620],
  light: [300, 950],
  erase: [1030, 1230],
  leave: [1230, 1650],
} as const
let passage: { target: number; clock: number; jumped: boolean } | null = null
function pass(target: number) {
  rewind = null
  lockedUntil = performance.now() + PASSAGE.leave[1]
  waiting = 0
  if (passage && passage.clock < PASSAGE.leave[0]) {
    passage.target = target
    passage.jumped = false
    return
  }
  jump(time())
  origin = target
  passage = { target, clock: 0, jumped: false }
  veil.hidden = false
}

function goTo(id: string, { immediate = false, menu = false } = {}) {
  expected = null
  const panel = panels.find((p) => p.id === id)
  if (!panel) return
  anchor = panel.stop
  if (!immediate && !reduced.matches) {
    // Déjà sur place : rien à charger.
    if (!passage && Math.abs(time() - panel.stop) < 0.02) return
    if (menu || passage || Math.abs(sceneAt(time()) - sceneAt(panel.stop)) > 1)
      return pass(panel.stop)
    if (through(time(), panel.stop)) return glide(panel.stop)
    const distance = Math.abs(panel.stop - time()) * PACE
    travel(panel.stop, Math.min(1.4 + distance * 0.16, 3.4), (x) => 1 - (1 - x) ** 4)
  } else {
    jump(panel.stop)
  }
}

// Les initiales du menu reprennent le dessin du logo. Le nom des liens est dans leur `aria-label`.
const glyph = (i: number, inside: string) =>
  `<svg viewBox="${LETTERS[i].x} 8 ${LETTERS[i].width} 48" aria-hidden="true">${inside}</svg>`
const coral = `<path class="bar" d="${BAR}"/>`
for (const nav of document.querySelectorAll('header nav, .menu nav'))
  nav.querySelectorAll('.letter').forEach((letter, i) => {
    const extra = i === 3 ? `<path class="accent" d="${ACCENT}"/>` : i === 0 ? coral : ''
    letter.innerHTML = glyph(i, `<path d="${LETTERS[i].path}"/>${extra}`)
  })

// Le menu montre le chapitre survolé ou ciblé au clavier, sinon le chapitre en cours.
const chapters = [...document.querySelectorAll<HTMLAnchorElement>('[data-chapter]')]
let aimed: Element | null = null
let leaving = 0
function showChapter() {
  for (const a of chapters)
    a.classList.toggle('is-shown', aimed ? a === aimed : a.hasAttribute('aria-current'))
}
/* R O M E est un menu : à la fin de l'ouverture, il annonce une fois ses quatre chapitres. */
let announcing = 0
function announce(rank = 0) {
  aimed = chapters[rank] ?? null
  showChapter()
  announcing = aimed ? window.setTimeout(announce, 950, rank + 1) : 0
}
function quiet() {
  if (!announcing) return
  clearTimeout(announcing)
  announcing = 0
  aimed = null
  showChapter()
}
for (const a of chapters) {
  a.querySelector<HTMLElement>('.name')!.dataset.hint = a.dataset.hint
  const aim = (to: Element | null) => () => {
    clearTimeout(leaving)
    quiet()
    aimed = to
    showChapter()
  }
  a.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && aim(a)())
  // Le temps d'amener la souris sur le nom qui vient de sortir.
  a.addEventListener('pointerleave', () => {
    clearTimeout(leaving)
    leaving = window.setTimeout(aim(null), 300)
  })
  a.addEventListener('focus', () => a.matches(':focus-visible') && aim(a)())
  a.addEventListener('blur', aim(null))
}

/* Au doigt, rien ne se survole : les quatre chapitres s'affichent en entier avant de choisir. */
const menu = document.querySelector<HTMLDialogElement>('.menu')!
function openMenu() {
  quiet()
  const current = chapterAt(time())
  for (const a of menu.querySelectorAll('nav a')) {
    setAttr(a, 'aria-current', a.getAttribute('href') === `#${current}` ? 'true' : null)
  }
  menu.classList.remove('is-leaving')
  menu.showModal()
}
/** Le contenu du menu s'efface tout de suite ; le fond noir attend `after` ms, le temps que l'écran de passage se ferme derrière lui. */
function closeMenu(after = 0) {
  const wait = Math.max(after, 100)
  menu.style.setProperty('--wait', `${wait}ms`)
  menu.classList.add('is-leaving')
  setTimeout(() => menu.close(), reduced.matches ? 0 : wait + 160)
}
menu.querySelector('.close')!.addEventListener('click', () => closeMenu())
for (const type of ['touchstart', 'touchmove', 'wheel', 'keydown'])
  menu.addEventListener(type, (e) => e.stopPropagation(), { passive: true })

// Le défilement ouvre les périodes deux par deux, ou une par une en hauteur ; un clic ouvre ou referme la période touchée.
const jobs = [...document.querySelectorAll<HTMLButtonElement>('.jobs button')]
const closed = new Set<number>()
let jobsRank = 0
/** Le temps où s'ouvre une période : deux par deux, ou une par une en hauteur. */
const jobRank = (i: number) => (tall ? i + 1 : Number(jobs[i].closest('li')!.dataset.job))
/** La période cliquée, quand elle est dans l'autre moitié : elle seule s'ouvre. */
let only: number | null = null
jobs.forEach((button, i) => {
  const row = button.closest('li')!
  row.addEventListener('click', (e) => {
    if (flat || passage || (e.target as Element).closest('p')) return
    const rank = jobRank(i)
    if (rank !== jobsRank) {
      only = i
      return glide(jobRest(rank - 1, tall))
    }
    if (!closed.delete(i)) closed.add(i)
    previous = ''
  })
})

document.querySelector('.open')!.addEventListener('click', openMenu)

/* La ligne de progression est découpée par chapitre ; à la souris, chaque morceau y mène. */
const marks = document.querySelector<HTMLElement>('.marks')!
CHAPTERS.forEach(([id, from], i) => {
  const start = i ? from : 0
  const mark = document.createElement('a')
  mark.href = `#${id}`
  mark.tabIndex = -1
  mark.textContent = document.querySelector(`[data-chapter=${id}]`)!.getAttribute('aria-label')
  mark.title = mark.textContent ?? ''
  const length = (CHAPTERS[i + 1]?.[1] ?? LENGTH) - start
  mark.style.cssText = `--from: ${start / LENGTH}; --share: ${length / LENGTH}`
  marks.append(mark)
})

// Pour qui n'a pas de messagerie installée, l'adresse se copie.
const copy = document.querySelector<HTMLButtonElement>('.copy')!
const mail = document.querySelector('.mail')!
if (navigator.clipboard) copy.hidden = false
const copied = document.querySelector('#copie')!
copy.addEventListener('click', async () => {
  const label = copy.textContent
  try {
    await navigator.clipboard.writeText(mail.textContent!)
    copy.textContent = 'Adresse copiée'
  } catch {
    // Copie refusée par le navigateur : l'adresse est sélectionnée, il reste à la copier au clavier.
    getSelection()?.selectAllChildren(mail)
    copy.textContent = 'Adresse sélectionnée'
  }
  copied.textContent = copy.textContent
  setTimeout(() => {
    copy.textContent = label
    copied.textContent = ''
  }, 2200)
})

/* Au clavier, choisir un chapitre amène le focus sur son titre : la touche Tab continue dans la scène, pas dans le menu. */
let expected: string | null = null
// Les scènes sans bouton ont aussi leur arrêt : la touche Tab n'en saute aucune.
for (const title of document.querySelectorAll<HTMLElement>(
  ':is(#rencontre, #ouvrages, #calcul, #scan) h2',
))
  title.tabIndex = 0
function arrive() {
  const title =
    expected && document.querySelector<HTMLElement>(`#${expected} :is(h1, h2:not(.unseen), .mail)`)
  expected = null
  if (!title) return false
  if (!title.matches('a, [tabindex]')) title.tabIndex = -1
  title.focus({ preventScroll: true })
  return true
}

document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
  if (!link || flat) return
  event.preventDefault()
  if (link.matches('.skip')) {
    // La suite se lit dans la scène affichée, pas au début du site.
    expected = panels.findLast((p) => p.el.classList.contains('is-on'))?.id ?? null
    if (arrive()) return
    const main = document.querySelector('main')!
    main.tabIndex = -1
    return main.focus({ preventScroll: true })
  }
  if (tall && link.dataset.chapter) return openMenu()
  if (link.matches('.again')) restart()
  else goTo(link.hash.slice(1), { menu: link.closest('header, dialog, .marks') !== null })
  if (event.detail === 0) expected = link.hash.slice(1)
  // L'écran de passage se ferme derrière le menu, puis le menu s'efface.
  if (menu.open) closeMenu(passage ? PASSAGE.close[1] : 0)
  if (link.hash !== location.hash) history.pushState(null, '', link.hash)
})

// Les étapes de la chaîne IA se parcourent aussi au clic.
document.querySelectorAll('.phases button').forEach((button, i) => {
  button.addEventListener('click', () => !passage && glide(phaseRest(i)))
})

// Le bouton Retour ramène à la scène précédente, sans quitter le site.
addEventListener('popstate', () => {
  if (!flat) goTo(location.hash.slice(1) || 'accueil', { menu: true })
})

// Au clavier, atteindre un lien hors champ amène son panneau à l'écran.
document.addEventListener('focusin', (event) => {
  const el = (event.target as Element).closest<HTMLElement>('.panel')
  if (!flat && el && !el.classList.contains('is-on')) {
    goTo(el.id)
    remember()
  }
})

let seen = 0
/** Dans la page défilante, la partie qu'on est en train de lire. Après une rotation, il serait trop tard pour la mesurer. */
let reading = 'accueil'
addEventListener(
  'scroll',
  () => {
    if (flat && innerWidth === seen)
      reading =
        panels.findLast((p) => p.el.getBoundingClientRect().top < innerHeight / 2)?.id ?? 'accueil'
  },
  { passive: true },
)
/** Dans la page défilante, un titre atteint par un lien ne passe pas sous l'en-tête, même sur deux lignes. */
const clearHeader = () => {
  root.style.scrollPaddingTop = flat ? `max(0px, ${header.offsetHeight}px - 2.5rem)` : ''
}
/** Passe de la scène à la page défilante, ou l'inverse, en gardant l'endroit où l'on était. */
function flatten(on: boolean) {
  if (on === flat) return
  // En plein trajet, aucune scène n'est affichée : on garde celle où il mène.
  const id = flat
    ? reading
    : (panels.findLast((p) => p.el.classList.contains('is-on')) ?? destination())?.id
  flat = on
  if (menu.open) menu.close()
  for (const button of jobs) button.disabled = on
  quiet()
  passage = null
  const moving = flight !== null
  flight = null
  veil.hidden = true
  root.classList.toggle('js', !on)
  root.classList.toggle('is-stepped', !on)
  root.classList.toggle('is-doc', on)
  if ('scrollRestoration' in history) history.scrollRestoration = on ? 'auto' : 'manual'
  if (on) {
    delete root.dataset.theme
    root.classList.remove('in-work')
    setHome(false, true)
    // Le bouton Menu du téléphone disparaît : les quatre liens reprennent leur rôle.
    for (const a of chapters) {
      a.tabIndex = 0
      a.removeAttribute('aria-hidden')
    }
    clearHeader()
    for (const { items } of sequences) for (const { el } of items) el.classList.add('is-lit')
    reading = id ?? 'accueil'
    if (reading !== 'accueil') document.getElementById(reading)!.scrollIntoView()
    else if (moving) scrollTo(0, 0)
  } else {
    intro = 1
    width = 0
    requestAnimationFrame(() => {
      // Lenis garde en mémoire la hauteur de l'ancienne page.
      lenis.resize()
      goTo(id ?? 'accueil', { immediate: true })
    })
  }
}

const header = document.querySelector('header')!
/* L'en-tête est en `difference` : le corail y changerait de teinte. La barre du R est donc posée à part, juste au-dessus. */
const bar = document.createElement('div')
bar.className = 'coral'
bar.innerHTML = glyph(0, coral)
header.after(bar)
const initial = header.querySelector('.letter svg')!
function placeBar() {
  const r = initial.getBoundingClientRect()
  bar.style.cssText = `left: ${r.left}px; top: ${r.top}px; width: ${r.width}px; height: ${r.height}px`
}
// Le R change de taille entre l'accueil et R O M E, et avec la taille de texte du visiteur.
new ResizeObserver(placeBar).observe(initial)
let width = 0
let height = 0
let strips = 24
let previous = ''
function resize() {
  // Au doigt, la barre du navigateur change la hauteur en plein défilement : seule une rotation compte.
  if (innerWidth !== seen || hover.matches) flatten(low.matches || spaced())
  seen = innerWidth
  clearHeader()
  if (flat) return
  const box = stage.getBoundingClientRect()
  if (box.width === width && box.height === height) return
  width = box.width
  height = box.height
  tall = width / height < 0.9
  strips = tall ? 10 : 24
  panels = placed(tall)
  // Sur téléphone, le bouton Menu remplace les quatre lettres pour le clavier et les lecteurs d'écran.
  for (const a of chapters) {
    a.tabIndex = tall ? -1 : 0
    setAttr(a, 'aria-hidden', tall ? 'true' : null)
  }
  const edge = parseFloat(getComputedStyle(header).paddingLeft)
  word.resize(width, height, edge)
  veilWord.resize(width, height, edge)
  placeBar()
  cloth?.resize(width, height)
  previous = ''
}

/* Entre l'accueil et R O M E, le menu se replie vers la gauche, change de forme sans être vu, puis se redéplie. */
const headerNav = header.querySelector('nav')!
let home: boolean | null = null
let homeTimer = 0
function setHome(on: boolean, now = false) {
  if (on === home) return
  home = on
  clearTimeout(homeTimer)
  const apply = () => {
    root.classList.toggle('is-home', on)
    headerNav.classList.remove('is-fading')
  }
  // Tant que le menu est caché (ouverture, page défilante), il change de forme aussitôt.
  if (now || reduced.matches || !root.classList.contains('is-open')) return apply()
  headerNav.classList.add('is-fading')
  // Un peu plus que le repli (0,16 s) : la transition ne démarre qu'au calcul de style suivant.
  homeTimer = window.setTimeout(apply, 200)
}

const pointer = { x: 0, y: 0 }
const eased = { x: 0, y: 0 }
let tall = false
if (hover.matches) {
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1
    pointer.y = 1 - (e.clientY / innerHeight) * 2
  })
}

/** Sans animation, la caméra ne voyage pas : elle passe d'un plan à l'autre. */
const nearestStop = (t: number) => {
  return (
    panels.findLast((p) => t >= p.from && t <= p.to)?.stop ??
    nearest(
      panels.map((p) => p.stop),
      t,
    )
  )
}

/** Les vues d'Axignis, et celle que l'on regarde. */
const AXIGNIS = ['ouvrages', 'calcul', 'chaine']
let view = 'ouvrages'
function updateDom(raw: number, t: number, ready: boolean) {
  // Au retour vers Rencontre, le projet s'efface dès le geste : le O ne se referme pas sur son texte.
  const leaving = anchor < INSIDE && t > INSIDE - 0.5 && t < 5.7 && performance.now() < lockedUntil
  // Et Rencontre revient un peu avant que le nom soit tout à fait recomposé.
  const early = !tall && anchor === 2 && t < 2.5 && performance.now() < lockedUntil
  for (const { el, id, from, to } of panels) {
    const here =
      (t >= from && t <= to && !(leaving && id === 'ouvrages')) ||
      (early && t >= from && (id === 'rencontre' || id === 'portrait'))
    el.classList.toggle('is-on', ready && here)
  }
  root.classList.toggle('is-open', intro > 0.86)
  marks.style.setProperty('--progress', (raw / LENGTH).toFixed(4))
  if (isLight(t)) root.dataset.theme = 'light'
  else delete root.dataset.theme
  // Sur l'accueil, le menu s'écrit en entier ; en le quittant, il redevient R O M E.
  setHome(!tall && t < 0.5)
  // Hors du passage dans le O et des bandes qui vont au sable ou en viennent, le fond est uni et sombre : les deux liens de droite gardent le même blanc.
  root.classList.toggle(
    'is-plain',
    t < 2.35 || (t > 7.85 && t < 10.6) || (t > 13.35 && t < 14.35) || t > 19,
  )
  root.classList.toggle('in-work', t >= WORK[0] && t <= WORK[1] && !leaving)
  for (const { name, items } of sequences) {
    const isJobs = name === 'job'
    const at: readonly number[] = isJobs ? jobsAt(tall) : PHASES
    const current = at.filter((start) => raw >= start).length || 1
    if (isJobs && current !== jobsRank) {
      jobsRank = current
      closed.clear()
      // En route vers la période cliquée, celles que l'on croise restent fermées.
      if (only !== null && anchor === jobRest(jobRank(only) - 1, tall))
        jobs.forEach((_, i) => {
          if (i !== only) closed.add(i)
        })
      else only = null
    }
    for (const [i, { el, rank: fixed, toggle, step }] of items.entries()) {
      const rank = isJobs ? jobRank(i) : fixed
      const open = rank === current && !(isJobs && closed.has(i))
      el.classList.toggle('is-lit', open)
      toggle?.setAttribute('aria-expanded', String(open))
      if (step) setAttr(step, 'aria-current', rank === current ? 'step' : null)
    }
  }
  const chapter = chapterAt(t)
  if (t >= WORK[0] && t <= WORK[1])
    view = panels.findLast((p) => p.id !== 'portrait' && t >= p.from - 0.3)?.id ?? view
  const work = panels.find((p) => t >= p.from && t <= p.to)?.id
  // Chaque projet a ses propres vues : seules celles du projet en cours sont proposées.
  for (const side of sides) {
    side.hidden = t < PANTRY !== AXIGNIS.includes(side.dataset.side!)
    setAttr(side, 'aria-current', side.dataset.side === view ? 'true' : null)
  }
  for (const link of links) {
    const on =
      link.dataset.chapter === chapter ||
      (work !== undefined && link.dataset.work?.split(' ').includes(work))
    setAttr(link, 'aria-current', on ? 'true' : null)
  }
  showChapter()
}

// L'ouverture ne se joue que si l'on arrive en haut de page, et cède au premier geste.
// Recharger la page, ou y revenir depuis un autre site, ramène à la scène quittée.
const PLACE = 'scene'
const arrival = (
  performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
)?.type
const left =
  arrival === 'reload' || arrival === 'back_forward' ? Number(sessionStorage.getItem(PLACE)) : 0
addEventListener('pagehide', () => sessionStorage.setItem(PLACE, String(flat ? 0 : anchor)))
let intro = reduced.matches || location.hash || left ? 1 : 0
let hurry = 1
for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
  addEventListener(type, () => (hurry = 5), { once: true, passive: true })
  addEventListener(type, quiet, { passive: true })
}

/** Le temps de l'étoffe, et le dernier instant où le visiteur a bougé quelque chose. */
let life = 0
let stirred = 0
let seenAt = -1
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown'])
  addEventListener(type, () => (stirred = performance.now()), { passive: true })

let last = 0
function tick(now: number) {
  requestAnimationFrame(tick)
  if (flat) return
  lenis.raf(now)
  const delta = last ? Math.min(now - last, 50) : 0
  last = now
  if (flight) {
    const x = ramp(now, flight.start, flight.start + flight.duration)
    flight.at = flight.from + (flight.to - flight.from) * flight.easing(x)
    if (x === 1) jump(flight.to)
  }
  if (reduced.matches) intro = 1
  else if (fontsReady && intro < 1) {
    intro = Math.min(intro + (delta * hurry) / INTRO, 1)
    if (intro === 1 && hurry === 1 && tall) announcing = window.setTimeout(announce, 500)
  }

  if (passage) {
    passage.clock += delta
    if (!passage.jumped && passage.clock >= PASSAGE.jump) {
      passage.jumped = true
      jump(passage.target)
    }
  }

  if (waiting && !passage && performance.now() > readyAt) {
    const direction = waiting
    waiting = 0
    lockedUntil = 0
    step(direction)
  }

  if (rewind !== null) {
    rewind = Math.min(rewind + delta / REWIND, 1)
    if (rewind === 1) {
      rewind = null
      jump(0)
    }
  }
  const raw = time()
  const t = reduced.matches ? nearestStop(raw) : raw + (rewind ?? 0)
  if (!reduced.matches) {
    eased.x += (pointer.x - eased.x) * 0.04
    eased.y += (pointer.y - eased.y) * 0.04
  }

  // Le faisceau suit le pointeur ; sans pointeur, il dérive lentement.
  // Sans geste pendant quelques secondes, tout s'immobilise : rien ne bouge à côté d'un texte qu'on lit.
  if (intro < 1 || passage || raw !== seenAt) stirred = now
  seenAt = raw
  const pace = reduced.matches ? 0 : 1 - ramp(now - stirred, 3200, 4600)
  life += (delta * pace) / 1000
  const sweep = 0.5 + eased.x * 0.36 + Math.sin(life * 0.35) * (tall ? 0.16 : 0.07)
  const beam = beamAt(t, intro, sweep, width, tall)

  if (passage) {
    const part = (from: number, to: number) => ramp(passage!.clock, from, to)
    // Le faisceau traverse le nom, puis toute la lumière s'allume.
    const light = smoothstep(part(...PASSAGE.light))
    veilWord.passage(
      part(...PASSAGE.close) - part(...PASSAGE.leave),
      part(...PASSAGE.write),
      part(...PASSAGE.erase),
      {
        x: (-0.35 + 0.85 * light) * width,
        width: width * (0.25 + 0.5 * light),
        force: 1 - Math.max(light - 0.45, 0) / 0.55,
      },
    )
    if (passage.clock >= PASSAGE.leave[1]) {
      passage = null
      veil.hidden = true
    }
  }
  root.classList.toggle('is-passing', passage !== null)
  const key = `${beam.force > 0.01 ? beam.x.toFixed(1) : ''} ${raw.toFixed(4)} ${t.toFixed(4)} ${intro.toFixed(4)}`
  const moved = key !== previous
  if (moved) {
    previous = key
    updateDom(raw, t, intro > 0.86)
    word.render(t, intro, strips, beam)
    meet.style.setProperty('--y', `${word.ledge.y.toFixed(1)}px`)
    portrait.style.setProperty('--y', `${word.ledge.y.toFixed(1)}px`)
    portrait.style.setProperty('--h', `${word.ledge.height.toFixed(1)}px`)
    portrait.style.setProperty('--r', `${word.ledge.right.toFixed(1)}px`)
  }
  if (expected && !passage && !menu.open && Math.abs(time() - anchor) < 0.02) arrive()

  // L'étoffe vit en permanence : la lumière suit le pointeur, les plis respirent.
  if (!moved && !pace) return
  // À l'ouverture, l'étoffe sort doucement du noir, une fois le nom éclairé.
  if (shade.style.opacity !== '1') shade.style.opacity = String(ramp(intro, 0.55, 1))
  const state = clothAt(t)
  const calm = ramp(t, INSIDE, INSIDE + 0.7)
  cloth?.render(
    state,
    strips,
    life,
    t,
    calm,
    {
      x: -0.55 + eased.x * 0.4 + Math.sin(life * 0.16) * 0.1,
      y: -0.35 - eased.y * 0.25,
    },
    beam,
  )
}

let fontsReady = false
document.fonts.ready.then(() => {
  fontsReady = true
  placeBar()
  root.classList.add('is-ready')
})
resize()
addEventListener('resize', resize)
// À l'image suivante : changer la mise en page pendant l'observation lève une erreur dans Safari.
new ResizeObserver(() =>
  requestAnimationFrame(() => {
    if (flat === (low.matches || spaced())) return clearHeader()
    seen = 0
    resize()
  }),
).observe(gauge)
if (!flat) {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  if (left) {
    // D'un format d'écran à l'autre, les arrêts diffèrent un peu : on prend le plus proche.
    anchor = nearest(rests(tall), left)
    jump(anchor)
  } else if (location.hash) goTo(location.hash.slice(1), { immediate: true })
}
requestAnimationFrame(tick)
