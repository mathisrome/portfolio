import type { Beam, ClothState } from './timeline'

const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }'

/**
 * L'étoffe : un champ de plis, éclairé de côté, sur lequel on tisse
 * un veston rayé, du satin, de la popeline ou un chevron anthracite. Uniquement les gris de la marque, et le sable pour la popeline.
 */
const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec2 uSize; uniform float uFrom, uTo, uWipe, uStrips, uTime, uTravel, uCalm;
uniform vec2 uLight; uniform vec3 uBeam; uniform float uDpr;
// --gris-950 et --gris-0, les deux extrêmes de tokens.css.
const vec3 INK = vec3(30., 29., 28.) / 255.;
const vec3 PAPER = vec3(247., 245., 241.) / 255.;
const vec3 SAND = vec3(214., 203., 184.) / 255.; // --sable

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Le bruit (x) et sa pente (yz). */
vec3 slope(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), d = 6. * f * (1. - f);
  float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), e = hash(i + vec2(1, 1));
  float k = a - b - c + e;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, d * (vec2(b - a, c - a) + k * u.yx));
}
float noise(vec2 p){ return slope(p).x; }

/** Les plis : hauteur (x) et pente (yz), en un seul calcul. */
vec3 folds(vec2 q){
  vec3 w = slope(q * vec2(1.3, .9) + 3.1 + uTravel * .25);
  q.x += .22 * w.x;
  vec2 dx = vec2(1. + .286 * w.y, .198 * w.z);
  vec3 n = slope(q * vec2(1.1, .55) + 8. + uTime * .015);
  float a = q.x * 4.2 + q.y * 1.5 + 1.9 * n.x;
  vec2 da = (4.2 + 2.09 * n.y) * dx + vec2(0., 1.5 + 1.045 * n.z);
  n = slope(q * vec2(1.9, .8) + 21.);
  float b = q.x * 9.5 + q.y * 2.4 + 2.6 * n.x;
  vec2 db = (9.5 + 4.94 * n.y) * dx + vec2(0., 2.4 + 2.08 * n.z);
  n = slope(q * 1.4 + 5.);
  float m = clamp((n.x - .25) / .55, 0., 1.);
  vec2 dm = 6. * m * (1. - m) / .55 * 1.4 * (n.y * dx + vec2(0., n.z));
  m = m * m * (3. - 2. * m);
  float s = .5 + .5 * sin(a), r = .5 + .5 * sin(b);
  float ps = pow(s, .7), pr = pow(r, 1.4);
  return vec3(
    s * ps * .3 + r * pr * m * .085,
    .255 * ps * cos(a) * da + .085 * (1.2 * pr * cos(b) * m * db + r * pr * dm)
  );
}

/** Le faisceau : une lame de lumière oblique. uBeam = centre, demi-largeur, force (en px CSS). */
float beam(vec2 c){
  float d = (c.x - uBeam.x + (c.y - uSize.y / uDpr * .5) * .34) / uBeam.y;
  return mix(1., .13 + 1.15 * exp(-d * d), uBeam.z);
}

/** Laine à chevrons : chaque fil a son relief, sa teinte et sa torsion. c en px CSS. */
float wool(vec2 c, float size){
  vec2 p = c / size;
  float col = floor(p.x / 7.);
  float dir = mod(col, 2.) * 2. - 1.;
  float u = p.x * dir + p.y;
  float yarn = floor(u);
  float round_ = sin(fract(u) * 3.14159);
  float along = p.x * dir - p.y;
  float twist = .5 + .5 * sin(along * 4.2 + yarn * 2.1);
  float tone = hash(vec2(yarn, floor(along * .22) + col * 7.));
  float spine = smoothstep(0., .5, abs(fract(p.x / 7.) - .5) * 2. < .9 ? 1. : .35);
  return (.3 + .7 * round_) * (.72 + .28 * twist) * (.62 + .76 * tone) * spine;
}

/** Rayure craie : de la laine blanche tissée, jamais un trait net. */
float chalk(vec2 c, float pitch, float size){
  float x = abs(fract(c.x / pitch) - .5) * pitch;
  if (x > 1.9) return 0.; // Entre deux rayures, rien à tisser.
  return smoothstep(1.9, .5, x + noise(c * vec2(.9, .22)) * .9) * (.35 + .65 * wool(c + 3., size));
}

vec2 turn(vec2 c, float a){ return vec2(c.x * cos(a) - c.y * sin(a), c.x * sin(a) + c.y * cos(a)); }

/** Le veston croisé : chemise noire, revers en pointe, surpiqûre, devant rayé. */
float suit(vec2 c, float light){
  vec2 size = uSize / uDpr;
  float S = max(size.x * .6, size.y * .64);
  vec2 q = vec2(c.x - size.x * .5, c.y) / S;
  float yarn = 1.5;

  float roll = .13 - .36 * q.y - .10 * q.y * q.y;
  float outer = q.y < .2 ? .60 : .60 - .80 * pow((q.y - .2) / 1.05, 1.18);
  float gorge = .20 + (.60 - q.x) * .13;

  // Chemise : popeline noire, avalée par l'ombre du revers.
  float inV = roll - q.x;
  if (inV > 0.) {
    float weave = .8 + .2 * sin(c.x * 2.1) * sin(c.y * 2.1);
    float crease = .5 + .5 * sin(q.x * 13. + q.y * 5. + 2.4 * noise(q * 3.));
    return (.006 + .026 * crease * crease * light) * weave * smoothstep(0., .16, inV);
  }

  bool collar = q.y < gorge && q.x < .42;
  bool lapel = collar || (q.y >= gorge && q.x < outer);
  float edge = collar ? min(.42 - q.x, 1.) : min((outer - q.x) * .86, q.x > .42 ? q.y - gorge : 1.);
  float seam = q.x < .42 ? abs(q.y - gorge) : 1.;

  if (lapel) {
    vec2 t = turn(c, collar ? -.95 : .36);
    float body = .115 * wool(t, yarn) + .30 * chalk(t, 62., yarn);
    float volume = .35 + .85 * smoothstep(0., .13, q.x - roll) * (1. - .28 * smoothstep(.12, .5, q.x - roll));
    float rim = smoothstep(.0055, .001, edge) * .05;
    // Surpiqûre à la main : points espacés, creusés dans la laine.
    // Les points suivent le bord : en travers sous le cran, de haut en bas ailleurs.
    bool top = !collar && q.x > .42 && q.y - gorge < (outer - q.x) * .86;
    float along = top ? q.x : collar ? q.y : q.y * 1.12;
    float stitch = smoothstep(.0021, .0008, abs(edge - .0135)) * smoothstep(.3, .38, abs(fract(along / .0155) - .5) * 1.3);
    float groove = smoothstep(.006, .0, abs(edge - .0135));
    float fold = smoothstep(.0045, 0., seam);
    return (body * (1. - .35 * groove) * (1. - .8 * fold) + rim + stitch * .16) * volume * light;
  }

  // Devant du veston, dans l'ombre portée du revers.
  float away = max(q.x - outer, 0.);
  if (q.y < gorge && q.x >= .42) away = min(min(q.x - .42, gorge - q.y), 1.);
  float shadow = 1. - .82 * exp(-away * 26.);
  float body = .10 * wool(c, yarn) + .27 * chalk(c, 62., yarn);
  return body * shadow * light;
}

vec3 fabric(float kind, vec2 px, vec2 q, float h, vec3 n){
  vec2 c = px / uDpr;
  vec3 l = normalize(vec3(uLight, .72));
  float diffuse = clamp(dot(n, l), 0., 1.);
  float gloss = max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.);

  // Satin noir. Les reflets restent assez bas pour un contraste de 7:1 sous le texte gris.
  if (kind > .5 && kind < 1.5) {
    float sheen = pow(gloss, 22.) * .058 + pow(gloss, 120.) * .024;
    return vec3((.006 + diffuse * .018 + sheen) * beam(c));
  }
  // Popeline sable : le fond des scènes claires.
  if (kind > 1.5 && kind < 2.5) {
    float shade = mix(1., .9 + .13 * diffuse / .8, uCalm);
    return SAND * min(shade, 1.) + (hash(floor(px)) - .5) * .008;
  }
  // Anthracite en gros plan, derrière les projets.
  if (kind > 2.5) {
    vec2 size = uSize / uDpr;
    vec2 bent = c + vec2(h * 60., h * 24.);
    float seamX = c.x - size.x * .965 - h * 20.;
    float seam = smoothstep(5., 0., abs(seamX));
    float stitch = smoothstep(1.3, .4, abs(seamX + 9.)) * smoothstep(.3, .4, abs(fract(c.y / 13.) - .5) * 1.3);
    float base = .098 * wool(bent, 2.6) * (.45 + .95 * diffuse);
    return vec3((base * (1. - .7 * seam) + stitch * .12) * beam(c));
  }
  return vec3(suit(c + vec2(h * 10., 0.), beam(c)) * (.82 + .3 * diffuse));
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 q = px / max(min(uSize.x, uSize.y), uSize.x * .62);
  vec3 fold = folds(q);
  float h = fold.x;
  vec3 n = normalize(vec3(-fold.yz, 1.35));

  // Les bandes s'ouvrent l'une après l'autre, comme une rayure qui s'élargit.
  float cell = px.x / uSize.x * uStrips;
  float open = clamp(uWipe * 1.6 - floor(cell) / uStrips * .6, 0., 1.);
  open = open * open * (3. - 2. * open);
  float kind = fract(cell) < open ? uTo : uFrom;

  vec3 color = fabric(kind, px, q, h, n);
  // Les étoffes sombres vont du gris le plus foncé au plus clair ; la popeline a déjà sa couleur.
  if (kind < 1.5 || kind > 2.5) color = mix(INK, PAPER, color);
  color += (hash(px + .37) - .5) / 255.;
  gl_FragColor = vec4(color, 1.);
}`

export class Cloth {
  private gl: WebGLRenderingContext
  private at: Record<string, WebGLUniformLocation | null> = {}

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: true,
    })
    if (!gl) throw new Error('WebGL indisponible')
    // Sans carte graphique, le processeur calcule chaque image du shader : la page se fige.
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer))
      throw new Error('WebGL logiciel')
    this.gl = gl
    const program = gl.createProgram()!
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    for (const name of [
      'uSize',
      'uFrom',
      'uTo',
      'uWipe',
      'uStrips',
      'uTime',
      'uTravel',
      'uCalm',
      'uLight',
      'uBeam',
      'uDpr',
    ]) {
      this.at[name] = gl.getUniformLocation(program, name)
    }
  }

  resize(width: number, height: number) {
    const ratio = Math.min(devicePixelRatio, 1.5)
    this.gl.uniform1f(this.at.uDpr, ratio)
    this.canvas.width = Math.round(width * ratio)
    this.canvas.height = Math.round(height * ratio)
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    this.gl.uniform2f(this.at.uSize, this.canvas.width, this.canvas.height)
  }

  render(
    state: ClothState,
    strips: number,
    time: number,
    travel: number,
    calm: number,
    light: { x: number; y: number },
    beam: Beam,
  ) {
    const { gl, at } = this
    gl.uniform1f(at.uFrom, state.from)
    gl.uniform1f(at.uTo, state.to)
    gl.uniform1f(at.uWipe, state.wipe)
    gl.uniform1f(at.uStrips, strips)
    gl.uniform1f(at.uTime, time)
    gl.uniform1f(at.uTravel, travel)
    gl.uniform1f(at.uCalm, calm)
    gl.uniform2f(at.uLight, light.x, light.y)
    gl.uniform3f(at.uBeam, beam.x, beam.width, beam.force)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
