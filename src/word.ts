import { BAR, CAP, GAPS, LETTERS, ORIGIN, UNIT } from './letters'
import {
  type Beam,
  counterOpen,
  HOLD,
  INSIDE,
  ramp,
  ringTurn,
  shots,
  smoothstep,
  whiteWipe,
  wordWipe,
} from './timeline'

/** Les couleurs de tokens.css : --gris-0, --gris-950, --corail et --sable. */
const WHITE = '#f7f5f1'
const BLACK = '#1e1d1c'
const CORAL = '#f25c4a'
const SAND = '#d6cbb8'
/** L'encre claire, et celle des lettres hors du faisceau (--gris-600). */
const LIT = [247, 245, 241]
const UNLIT = [79, 75, 70]

/** Largeurs et espaces des lettres, dans l'unité des cadrages. */
const WIDTHS = LETTERS.map((l) => l.width * UNIT)
const SPACES = GAPS.map((gap) => gap * UNIT)

/** Marges gardées sous le nom, et au-dessus pour l'en-tête, en px. */
const FOOT = 26
const HEAD = 72
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const clamp = (x: number) => ramp(x, 0, 1)

/** Même loi d'ouverture que les bandes de l'étoffe (voir cloth.ts). */
const opening = (wipe: number, i: number, n: number) =>
  smoothstep(clamp(wipe * 1.6 - (i / n) * 0.6))

/** ROME, à plat : quatre tracés vectoriels redessinés nets à chaque échelle. */
export class Word {
  private ctx: CanvasRenderingContext2D
  private paths = LETTERS.map((l) => new Path2D(l.path))
  private bar = new Path2D(BAR)
  private base: { x: number; y: number }[] = []
  private away: { x: number; y: number }[] = []
  private times: number[] = []
  private frames: number[][] = []
  /** Le rebord derrière lequel le portrait s'installe, en pixels. */
  ledge = { y: 0, height: 0, right: 0 }
  private width = 1
  private height = 1
  private ratio = 1
  private portrait = false
  private blank = false

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
  }

  /** `edge` : la marge des textes, en pixels. Le nom entier s'y aligne à gauche comme à droite. */
  resize(width: number, height: number, edge: number) {
    this.width = width
    this.height = height
    this.blank = false
    this.ratio = Math.min(devicePixelRatio, 2)
    this.canvas.width = Math.round(width * this.ratio)
    this.canvas.height = Math.round(height * this.ratio)
    const portrait = width / height < 0.9
    this.portrait = portrait
    const w = WIDTHS
    // Le logo tient toujours sur une ligne. En hauteur, ses lettres s'écartent plus loin : le cadre y est plus large qu'elles.
    const name = w.reduce((a, b) => a + b) + SPACES.reduce((a, b) => a + b)
    let x = -name / 2
    this.base = w.map((letter, i) => {
      const center = x + letter / 2
      x += letter + (SPACES[i] ?? 0)
      return { x: center, y: 0 }
    })
    this.away = [-1.5, -0.5, 0.5, 1.5].map((n) => ({ x: n * (portrait ? 5400 : 2700), y: 0 }))

    const list = shots(portrait)
    this.times = list.map((s) => s.t)
    this.frames = list.map((s) => {
      const fit =
        s.focus === 'word'
          ? (name * width) / (width - 2 * edge)
          : s.span
            ? w[s.focus] / s.span
            : s.minW
      const h = Math.max(s.h, (fit * height) / width)
      const c = s.focus === 'word' ? { x: 0, y: 0 } : this.place(s.focus, s.apart)
      if (s.side) {
        const way = s.side === 'left' ? 1 : -1
        c.x +=
          way * (((width / 2 - edge) * h) / height - (s.focus === 'word' ? name : w[s.focus]) / 2)
      }
      let y = c.y - s.oy * h
      // Sur un écran bas et large, le nom remonte : il garde une marge au-dessus de la ligne de progression.
      // Dans une fenêtre très large, il reste sous l'en-tête.
      if (!portrait && s.focus === 'word') {
        y = Math.max(y, CAP / 2 - h / 2 + (FOOT * h) / height)
        y = Math.min(y, h / 2 - CAP / 2 - (HEAD * h) / height)
      }
      return [c.x - (s.ox * h * width) / height, y, Math.log(h), s.apart]
    })
  }

  private place(i: number, apart: number) {
    return {
      x: this.base[i].x + this.away[i].x * apart,
      y: this.base[i].y + this.away[i].y * apart,
    }
  }

  /** Le cadrage à l'instant t : centre, hauteur visible (en logarithme) et écart des lettres. */
  private frame(t: number) {
    const { times, frames } = this
    let i = times.findIndex((time) => time > t)
    if (i === -1) i = times.length - 1
    i = Math.max(i, 1)
    const k = smooth(clamp((t - times[i - 1]) / (times[i] - times[i - 1])))
    return frames[i - 1].map((v, n) => v + (frames[i][n] - v) * k)
  }

  /** `intro` : 0 noir, 1 en place. */
  render(t: number, intro: number, strips: number, beam: Beam) {
    const { ctx, width, height, ratio } = this
    const reveal = wordWipe(t)
    // Pendant les projets, le nom est absent : rien à effacer de nouveau à chaque image.
    if (reveal === 0 && this.blank) return
    this.blank = reveal === 0
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    if (this.blank) return
    const [x, y, logh, apart] = this.frame(t)
    const scale = height / Math.exp(logh)

    // La première ligne de lettres : RO en hauteur, tout le mot en largeur.
    // Le portrait et le texte posés dessus ne suivent plus le nom quand il repart : ils s'effacent sur place.
    const rest = this.frame(Math.min(t, HOLD[this.portrait ? 1 : 0]))
    const size = height / Math.exp(rest[2])
    this.ledge = {
      y: height / 2 + (this.place(0, rest[3]).y - CAP / 2 - rest[1]) * size,
      height: CAP * size,
      right: width / 2 - (this.place(3, rest[3]).x + WIDTHS[3] / 2 - rest[0]) * size,
    }

    const ink = this.lit(beam)
    if (intro < 1) {
      // À l'ouverture, ROME s'écrit lettre après lettre, de gauche à droite ; le faisceau vient ensuite l'éclairer.
      for (const [i, path] of this.paths.entries()) {
        const drawn = smooth(clamp((intro / 0.4 - i * 0.24) / 0.24))
        if (drawn === 0) continue
        if (drawn === 1) {
          this.shape(path, i, x, y, scale, apart, ink)
          continue
        }
        const left = width / 2 + (this.place(i, apart).x - WIDTHS[i] / 2 - x) * scale
        ctx.save()
        ctx.beginPath()
        ctx.rect(left - 2, 0, drawn * (WIDTHS[i] * scale + 4), height)
        ctx.clip()
        this.shape(path, i, x, y, scale, apart, ink)
        ctx.restore()
      }
      return
    }

    const open = t < INSIDE ? counterOpen(t) : 0
    // Dessiné sous le O et un peu plus large que son vide (15 unités) : aucun filet noir entre les deux.
    if (open > 0) this.disc(open * 16, x, y, scale, apart)

    const white = whiteWipe(t)
    if (reveal < 1) this.clipped(reveal, strips, () => this.letters(x, y, scale, apart, BLACK))
    else if (white < 1) {
      this.letters(x, y, scale, apart, BLACK)
      this.clipped(white, strips, () => {
        ctx.clearRect(0, 0, width, height)
        this.letters(x, y, scale, apart, ink)
      })
    } else this.letters(x, y, scale, apart, ink)

    const turn = t < INSIDE ? ringTurn(t) : 0
    if (turn > 0) {
      // Un disque au rayon extérieur du O (24 unités), pas l'anneau seul : sa jonction avec le vide se verrait.
      ctx.globalAlpha = turn
      this.disc(24, x, y, scale, apart)
      ctx.globalAlpha = 1
    }
  }

  /** L'écran de passage : un rideau noir tombe (`cover`), le nom s'écrit de gauche à droite jusqu'à `written`,
   * s'efface dans le même sens à partir de `erased`, puis le rideau remonte. Les trois vont de 0 à 1. */
  passage(cover: number, written: number, erased: number, beam: Beam) {
    const { ctx, width, height, ratio } = this
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    if (cover <= 0) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, width, smooth(cover) * height)
    ctx.clip()
    ctx.fillStyle = BLACK
    ctx.fillRect(0, 0, width, height)
    const from = smooth(erased) * width
    const to = smooth(written) * width
    if (to > from) {
      ctx.beginPath()
      ctx.rect(from, 0, to - from, height)
      ctx.clip()
      const [x, y, logh] = this.frames[0]
      this.letters(x, y, height / Math.exp(logh), 0, this.lit(beam))
    }
    ctx.restore()
  }

  /** L'encre : presque noire, sauf là où passe le faisceau (même lame que dans cloth.ts). */
  private lit(beam: Beam): string | CanvasGradient {
    if (beam.force < 0.01) return WHITE
    const { ctx, height } = this
    const slope = 0.34
    const reach = (beam.width * 2.2) / (1 + slope * slope)
    const g = ctx.createLinearGradient(
      beam.x - reach,
      height / 2 - reach * slope,
      beam.x + reach,
      height / 2 + reach * slope,
    )
    for (let i = 0; i <= 16; i++) {
      const d = (i / 8 - 1) * 2.2
      const shade = (1 - Math.exp(-d * d)) * beam.force
      const tone = LIT.map((lit, n) => Math.round(lit - (lit - UNLIT[n]) * shade))
      g.addColorStop(i / 16, `rgb(${tone.join(' ')})`)
    }
    return g
  }

  /** Un disque de sable au centre du O, de rayon donné dans l'unité du logo. */
  private disc(radius: number, x: number, y: number, scale: number, apart: number) {
    const { ctx, width, height } = this
    const o = this.place(1, apart)
    ctx.beginPath()
    ctx.arc(
      width / 2 + (o.x - x) * scale,
      height / 2 + (o.y - y) * scale,
      radius * UNIT * scale,
      0,
      Math.PI * 2,
    )
    ctx.fillStyle = SAND
    ctx.fill()
  }

  private shape(
    path: Path2D,
    i: number,
    x: number,
    y: number,
    scale: number,
    apart: number,
    color: string | CanvasGradient,
  ) {
    const { ctx, width, height } = this
    const p = this.place(i, apart)
    const { x: left, width: wide } = LETTERS[i]
    const size = scale * UNIT
    // Une lettre hors champ ne se voit pas : inutile de la tracer, surtout agrandie.
    if (Math.abs(p.x - x) * scale > width / 2 + (wide * size) / 2 + 2) return
    const matrix = new DOMMatrix([
      size,
      0,
      0,
      size,
      width / 2 + (p.x - x) * scale - (left + wide / 2) * size,
      height / 2 + (p.y - y) * scale - ORIGIN * size,
    ])
    const placed = new Path2D()
    placed.addPath(path, matrix)
    if (typeof color !== 'string') {
      // Un liseré, comme l'arête d'une broderie : le nom se devine même hors du faisceau.
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgb(247 245 241 / 0.2)'
      ctx.stroke(placed)
    }
    // Après le liseré : les deux tracés du R se recouvrent, l'encre cache leur jonction.
    ctx.fillStyle = color
    ctx.fill(placed)
    if (i === 0) {
      // La barre garde son corail, même hors du faisceau.
      const bar = new Path2D()
      bar.addPath(this.bar, matrix)
      ctx.fillStyle = CORAL
      ctx.fill(bar)
    }
  }

  private letters(
    x: number,
    y: number,
    scale: number,
    apart: number,
    color: string | CanvasGradient,
  ) {
    this.paths.forEach((path, i) => {
      this.shape(path, i, x, y, scale, apart, color)
    })
  }

  private clipped(wipe: number, strips: number, draw: () => void) {
    const { ctx, width, height } = this
    const cell = width / strips
    ctx.save()
    ctx.beginPath()
    for (let i = 0; i < strips; i++) {
      const open = opening(wipe, i, strips) * cell
      ctx.rect(i * cell, 0, open, height)
    }
    ctx.clip()
    draw()
    ctx.restore()
  }
}
