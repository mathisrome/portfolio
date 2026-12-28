import { CAP, COUNTER, GAPS, LETTERS } from './letters'
import {
  type Beam,
  counterLight,
  HOLD,
  INSIDE,
  ramp,
  shots,
  smoothstep,
  wordWipe,
} from './timeline'

const WHITE = '#f2f2f2'
/** Le rideau citron et l'encre posée dessus (--citron et --on-citron dans style.css). */
const CITRON = 'rgb(214 242 15)'
const INK = '#161616'

/** Marge gardée sous le nom, en px. */
const FOOT = 26
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const clamp = (x: number) => ramp(x, 0, 1)

/** Même loi d'ouverture que les bandes de l'étoffe (voir cloth.ts). */
const opening = (wipe: number, i: number, n: number) =>
  smoothstep(clamp(wipe * 1.6 - (i / n) * 0.6))

/** ROME, à plat : quatre tracés vectoriels redessinés nets à chaque échelle. */
export class Word {
  private ctx: CanvasRenderingContext2D
  private paths = LETTERS.map((l) => new Path2D(l.path))
  private counter = new Path2D(COUNTER)
  private base: { x: number; y: number }[] = []
  private away: { x: number; y: number }[] = []
  private times: number[] = []
  private frames: number[][] = []
  /** Le rebord derrière lequel le portrait s'installe, en pixels. */
  ledge = { y: 0, height: 0 }
  private width = 1
  private height = 1
  private ratio = 1
  private portrait = false

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
  }

  /** `edge` : la marge des textes, en pixels. Le nom entier s'y aligne à gauche comme à droite. */
  resize(width: number, height: number, edge: number) {
    this.width = width
    this.height = height
    this.ratio = Math.min(devicePixelRatio, 2)
    this.canvas.width = Math.round(width * this.ratio)
    this.canvas.height = Math.round(height * this.ratio)
    const portrait = width / height < 0.9
    this.portrait = portrait
    const w = LETTERS.map((l) => l.width)
    let name: number

    if (portrait) {
      // En hauteur, le nom se plie : RO sur ME.
      const top = w[0] + GAPS[0] + w[1]
      const bottom = w[2] + GAPS[2] + w[3]
      const line = CAP / 2 + 130
      name = Math.max(top, bottom)
      this.base = [
        { x: -bottom / 2 + w[0] / 2, y: -line },
        { x: -bottom / 2 + top - w[1] / 2, y: -line },
        { x: -bottom / 2 + w[2] / 2, y: line },
        { x: bottom / 2 - w[3] / 2, y: line },
      ]
      this.away = [
        { x: -800, y: -4400 },
        { x: 3400, y: -4400 },
        { x: -800, y: 4400 },
        { x: 3400, y: 4400 },
      ]
    } else {
      const total = w.reduce((a, b) => a + b) + GAPS.reduce((a, b) => a + b)
      let x = -total / 2
      name = total
      this.base = w.map((letter, i) => {
        const center = x + letter / 2
        x += letter + (GAPS[i] ?? 0)
        return { x: center, y: 0 }
      })
      this.away = [-1.5, -0.5, 0.5, 1.5].map((n) => ({ x: n * 2700, y: 0 }))
    }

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
      if (!portrait && s.focus === 'word') y = Math.max(y, CAP / 2 - h / 2 + (FOOT * h) / height)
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
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const reveal = wordWipe(t)
    if (reveal === 0) return
    const [x, y, logh, apart] = this.frame(t)
    const scale = height / Math.exp(logh)

    // La première ligne de lettres : RO en hauteur, tout le mot en largeur.
    // Le portrait et le texte posés dessus ne suivent plus le nom quand il repart : ils s'effacent sur place.
    const rest = this.frame(Math.min(t, HOLD[this.portrait ? 1 : 0]))
    const size = height / Math.exp(rest[2])
    this.ledge = {
      y: height / 2 + (this.place(0, rest[3]).y - CAP / 2 - rest[1]) * size,
      height: CAP * size,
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
        const left = width / 2 + (this.place(i, apart).x - LETTERS[i].width / 2 - x) * scale
        ctx.save()
        ctx.beginPath()
        ctx.rect(left - 2, 0, drawn * (LETTERS[i].width * scale + 4), height)
        ctx.clip()
        this.shape(path, i, x, y, scale, apart, ink)
        ctx.restore()
      }
      return
    }

    if (reveal < 1) this.clipped(reveal, strips, () => this.letters(x, y, scale, apart, ink))
    else this.letters(x, y, scale, apart, ink)

    const glow = t < INSIDE ? counterLight(t) : 0
    if (glow > 0) {
      ctx.globalAlpha = glow
      this.shape(this.counter, 1, x, y, scale, apart, WHITE)
      ctx.globalAlpha = 1
    }
  }

  /** L'écran de passage : un rideau citron tombe (`cover`), le nom s'écrit de gauche à droite jusqu'à `written`,
   * s'efface dans le même sens à partir de `erased`, puis le rideau remonte. Les trois vont de 0 à 1. */
  passage(cover: number, written: number, erased: number) {
    const { ctx, width, height, ratio } = this
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    if (cover <= 0) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, width, smooth(cover) * height)
    ctx.clip()
    ctx.fillStyle = CITRON
    ctx.fillRect(0, 0, width, height)
    const from = smooth(erased) * width
    const to = smooth(written) * width
    if (to > from) {
      ctx.beginPath()
      ctx.rect(from, 0, to - from, height)
      ctx.clip()
      const [x, y, logh] = this.frames[0]
      this.letters(x, y, height / Math.exp(logh), 0, INK)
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
      const tone = Math.round(242 - (242 - (64 + 178 * Math.exp(-d * d))) * beam.force)
      g.addColorStop(i / 16, `rgb(${tone} ${tone} ${tone})`)
    }
    return g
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
    const placed = new Path2D()
    placed.addPath(
      path,
      new DOMMatrix([
        scale,
        0,
        0,
        scale,
        width / 2 + (p.x - LETTERS[i].width / 2 - x) * scale,
        height / 2 + (p.y - LETTERS[i].height / 2 - y) * scale,
      ]),
    )
    ctx.fillStyle = color
    ctx.fill(placed)
    if (typeof color !== 'string') {
      // Un liseré, comme l'arête d'une broderie : le nom se devine même hors du faisceau.
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgb(255 255 255 / 0.2)'
      ctx.stroke(placed)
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
