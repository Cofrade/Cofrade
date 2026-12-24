// Las dos escenas del perfil, dibujadas solo con caracteres.
//
//   dibujarPortada: guardia de noche. Un servidor se cae y alguien va a arreglarlo.
//   dibujarCierre:  la orilla de un lago con el reflejo de la luna.
//
// Las funciones no guardan estado: con el mismo segundo pintan siempre lo mismo, y
// por eso el final de cada GIF enlaza con su principio.
//
// Cada material tiene su propia rejilla y sus propios símbolos. De cerca son letras
// sueltas; de lejos se lee la escena. La idea viene de los vídeos de @ansenjeo.

export const DURACION = 10 // segundos que dura el bucle
export const FUENTE = 'Iosevka'

type RGB = readonly [number, number, number]

const NOCHE: RGB = [8, 10, 18]
const HIERBA: RGB = [58, 158, 112]
const PIEDRA: RGB = [138, 154, 200]
const LUNA: RGB = [223, 230, 245]
const FAROL: RGB = [255, 176, 84]
const ALARMA: RGB = [255, 84, 74]
const CORRECTO: RGB = [96, 214, 150]

// De menos a más tinta.
const TINTA = ' .:-=+*oa#%@'

// Momentos de la historia, en segundos.
const FALLO = 0.8
const LLEGA = 4.6
const ARREGLADO = 6.8

/** Lo único que se usa del contexto 2D. */
export type Lienzo = {
  fillStyle: unknown
  font: string
  textAlign: string
  textBaseline: string
  fillRect(x: number, y: number, w: number, h: number): void
  fillText(texto: string, x: number, y: number): void
}

/** Número entre 0 y 1 que depende solo de n: azar que se repite siempre igual. */
function azar(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

const limitar = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const mezclar = (a: number, b: number, t: number) => a + (b - a) * t

function color(base: RGB, brillo: number): string {
  // Se redondea a 16 niveles: apenas se nota y el GIF pesa mucho menos.
  const b = Math.round(limitar(brillo, 0, 1.25) * 16) / 16
  const c = base.map((v, i) => Math.round(limitar(mezclar(NOCHE[i], v, b), 0, 255)))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function sumar(base: RGB, luz: RGB, cantidad: number): RGB {
  const q = Math.round(limitar(cantidad) * 8) / 8
  return [mezclar(base[0], luz[0], q), mezclar(base[1], luz[1], q), mezclar(base[2], luz[2], q)]
}

type Punto = { x: number; y: number }
type Foco = Punto & { color: RGB; radio: number; fuerza: number }

export function dibujarPortada(ctx: Lienzo, ancho: number, alto: number, segundo: number): void {
  const t = ((segundo % DURACION) + DURACION) % DURACION
  const horizonte = alto * 0.46
  const suelo = alto * 0.74 // donde se apoyan los servidores
  const camino = suelo + 20 // por donde camina la persona de guardia

  const cuantos = 4
  const averiado = 2
  const servidores = Array.from({ length: cuantos }, (_, i) => ({
    x: ancho * ((i + 0.62) / (cuantos + 0.25)),
    y: suelo - (i % 2) * 12,
    alto: 150 + (i % 2) * 22,
  }))
  const roto = servidores[averiado]
  const enFallo = t >= FALLO && t < ARREGLADO

  // La persona entra por la izquierda, para junto al servidor roto y sale por la derecha.
  const parada = roto.x - 74
  const persona: Punto = { x: 0, y: camino }
  if (t < LLEGA) persona.x = mezclar(-90, parada, t / LLEGA)
  else if (t < ARREGLADO) persona.x = parada
  else persona.x = mezclar(parada, ancho + 90, (t - ARREGLADO) / (DURACION - ARREGLADO))
  const andando = t < LLEGA || t >= ARREGLADO

  // La luz se apaga al llegar a los bordes para que no dé un salto al repetirse.
  const dentro = limitar(Math.min(persona.x + 90, ancho + 90 - persona.x) / 80)
  const focos: Foco[] = [
    { x: persona.x + 24, y: persona.y - 30, color: FAROL, radio: 150, fuerza: dentro },
  ]
  if (enFallo) {
    const latido = 0.65 + 0.35 * Math.sin(t * Math.PI * 4)
    focos.push({ x: roto.x, y: roto.y - 20, color: ALARMA, radio: 115, fuerza: latido })
  }

  ctx.fillStyle = color(NOCHE, 1)
  ctx.fillRect(0, 0, ancho, alto)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  cielo(ctx, ancho, horizonte, t)
  hierba(ctx, ancho, horizonte, suelo - 6, t, focos)
  cables(ctx, servidores, averiado, enFallo, t)
  servidores.forEach((s, i) => servidor(ctx, s, i, i === averiado && enFallo, focos, t))
  hierba(ctx, ancho, suelo - 6, camino, t, focos)
  etiqueta(ctx, roto, t)
  if (!andando) chispas(ctx, roto, t)
  figura(ctx, persona, t, andando)
  hierba(ctx, ancho, camino, alto + 10, t, focos)
}

/** Luz de cada punto de la luna: el borde algo apagado y tres mares oscuros. */
function brilloLuna(x: number, y: number, radio: number): number {
  const d = Math.hypot(x, y) / radio
  const mares =
    0.4 * limitar(1.3 - Math.hypot(x + 12, y + 8) / 15) +
    0.32 * limitar(1.3 - Math.hypot(x - 14, y - 12) / 11) +
    0.28 * limitar(1.3 - Math.hypot(x - 8, y + 22) / 8)
  return 1 - 0.35 * d * d - mares + 0.1 * (azar(x * 7 + y * 13) - 0.5)
}

function cielo(ctx: Lienzo, ancho: number, horizonte: number, t: number): void {
  ctx.font = `10px ${FUENTE}`
  const estrellas = Math.round(ancho / 11)
  for (let i = 0; i < estrellas; i++) {
    const parpadeo = 0.5 + 0.5 * Math.sin((2 * Math.PI * (1 + (i % 3)) * t) / DURACION + i)
    ctx.fillStyle = color(LUNA, 0.16 + 0.4 * azar(i) * parpadeo)
    const signo = azar(i + 50) > 0.9 ? '+' : '.'
    ctx.fillText(signo, azar(i + 100) * ancho, azar(i + 200) * horizonte * 0.92)
  }

  const cx = ancho * 0.735
  const cy = horizonte * 0.4
  const radio = Math.min(48, horizonte * 0.3)
  ctx.font = `8px ${FUENTE}`
  for (let y = -radio; y <= radio; y += 7) {
    for (let x = -radio; x <= radio; x += 4.6) {
      const d = Math.hypot(x, y) / radio
      if (d > 1) continue
      const brillo = brilloLuna(x, y, radio)
      ctx.fillStyle = color(LUNA, brillo)
      ctx.fillText(TINTA[Math.floor(limitar(brillo) * (TINTA.length - 1))], cx + x, cy + y)
    }
  }

  // Montes al fondo, casi del color de la noche.
  ctx.font = `10px ${FUENTE}`
  for (let x = 0; x < ancho; x += 6) {
    const cima = 26 * Math.abs(Math.sin(x * 0.0061 + 1)) + 12 * Math.abs(Math.sin(x * 0.017))
    for (let y = 0; y < cima; y += 9) {
      const arriba = y + 9 >= cima
      ctx.fillStyle = color(PIEDRA, arriba ? 0.34 : 0.14)
      ctx.fillText(arriba ? '^' : ':', x, horizonte - y)
    }
  }
}

function hierba(
  ctx: Lienzo,
  ancho: number,
  desde: number,
  hasta: number,
  t: number,
  focos: Foco[],
): void {
  // Las filas de cerca van más separadas y con letras más grandes: da profundidad.
  let y = desde
  for (let fila = 0; y < hasta; fila++) {
    const cerca = limitar((y - desde * 0.9) / 260)
    const cuerpo = Math.round(9 + 6 * cerca)
    const paso = cuerpo * 0.6
    ctx.font = `${cuerpo}px ${FUENTE}`
    const semilla = Math.round(y) * 31
    for (let c = 0; c * paso < ancho + paso; c++) {
      const n = azar(semilla + c)
      if (n < 0.1) continue
      const x = (c + azar(semilla + c + 0.5) - 0.5) * paso
      const by = y + (azar(semilla + c + 0.25) - 0.5) * 7

      // Una racha de viento que cruza el prado dos veces por bucle.
      const viento = Math.sin(x * 0.011 + y * 0.02 - (4 * Math.PI * t) / DURACION)
      const angulo = (azar(semilla + c + 0.75) - 0.5) * 1.7 + viento * 0.8
      const signo = angulo > 0.42 ? '/' : angulo < -0.42 ? '\\' : n > 0.9 ? "'" : '|'

      let tono: RGB = HIERBA
      let brillo = 0.2 + 0.42 * n * n + 0.12 * cerca + 0.14 * Math.max(0, viento)
      for (const f of focos) {
        const d = Math.hypot(x - f.x, (by - f.y - 30) * 1.7) / f.radio
        const luz = f.fuerza * Math.exp(-d * d * 1.6)
        if (luz < 0.06) continue
        tono = sumar(tono, f.color, luz * 0.75)
        brillo += luz * 0.7
      }
      ctx.fillStyle = color(tono, brillo)
      ctx.fillText(signo, x, by)
    }
    y += 5 + 4 * cerca
  }
}

type Servidor = Punto & { alto: number }
const ANCHO_SERVIDOR = 84

function servidor(
  ctx: Lienzo,
  s: Servidor,
  indice: number,
  fallo: boolean,
  focos: Foco[],
  t: number,
): void {
  const cw = 6
  const ch = 10
  const columnas = ANCHO_SERVIDOR / cw
  const filas = Math.round(s.alto / ch)
  const izquierda = s.x - ANCHO_SERVIDOR / 2
  const techo = s.y - filas * ch

  ctx.fillStyle = color(NOCHE, 1)
  ctx.fillRect(izquierda - 4, techo - 4, ANCHO_SERVIDOR + 20, filas * ch + 6)
  ctx.font = `11px ${FUENTE}`

  // Lateral en sombra, dos columnas, para que tenga volumen.
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = color(PIEDRA, 0.34 - 0.1 * c)
      ctx.fillText('%', izquierda + ANCHO_SERVIDOR + 3 + c * cw, techo + (f + 0.5) * ch - 2)
    }
  }

  for (let f = 0; f < filas; f++) {
    const y = techo + (f + 0.5) * ch
    const borde = f === 0 || f === filas - 1
    for (let c = 0; c < columnas; c++) {
      const x = izquierda + (c + 0.5) * cw
      const lado = c === 0 || c === columnas - 1
      const n = azar(indice * 1000 + f * 40 + c)
      const ranura = f % 2 === 1

      let signo = ranura ? '=' : n > 0.6 ? '#' : n > 0.25 ? '%' : '+'
      if (ranura && (c === 1 || c === columnas - 2)) signo = c === 1 ? '[' : ']'
      if (lado) signo = '|'
      if (borde) signo = lado ? '+' : '='

      let tono: RGB = PIEDRA
      // La luna está arriba a la derecha: más luz cuanto más arriba y a la derecha.
      let brillo = 0.34 + 0.34 * (c / columnas) + 0.26 * (1 - f / filas) + 0.2 * (n - 0.5)
      if (!ranura && !lado && !borde) brillo *= 0.62

      const luzLed = ranura && !borde && (c === columnas - 4 || c === columnas - 5)
      if (luzLed) {
        const encendido = azar(indice * 77 + f * 9 + c + Math.floor(t * 4) * 13) > 0.35
        signo = fallo ? '!' : 'o'
        tono = fallo ? ALARMA : CORRECTO
        brillo = fallo ? (Math.floor(t * 4) % 2 ? 1.1 : 0.4) : encendido ? 0.95 : 0.3
      } else {
        for (const foco of focos) {
          const d = Math.hypot(x - foco.x, y - foco.y) / foco.radio
          const luz = foco.fuerza * Math.exp(-d * d * 2)
          tono = sumar(tono, foco.color, luz * 0.6)
          brillo += luz * 0.35
        }
      }
      ctx.fillStyle = color(tono, brillo)
      ctx.fillText(signo, x, y)
    }
  }
}

function cables(
  ctx: Lienzo,
  servidores: Servidor[],
  averiado: number,
  enFallo: boolean,
  t: number,
): void {
  ctx.font = `10px ${FUENTE}`
  for (let i = 0; i + 1 < servidores.length; i++) {
    const a = { x: servidores[i].x + 44, y: servidores[i].y - servidores[i].alto + 14 }
    const b = { x: servidores[i + 1].x - 44, y: servidores[i + 1].y - servidores[i + 1].alto + 14 }
    const cortado = enFallo && (i === averiado || i + 1 === averiado)
    const pasos = Math.floor((b.x - a.x) / 6)
    const paquete = Math.floor(((t * 0.8 + i * 0.3) % 1) * pasos)
    for (let p = 0; p <= pasos; p++) {
      const u = p / pasos
      const y = mezclar(a.y, b.y, u) + 34 * 4 * u * (1 - u)
      const esPaquete = !cortado && p === paquete
      ctx.fillStyle = esPaquete ? color(CORRECTO, 1) : color(PIEDRA, cortado ? 0.22 : 0.42)
      ctx.fillText(esPaquete ? 'o' : '~', mezclar(a.x, b.x, u), y)
    }
  }
}

function etiqueta(ctx: Lienzo, s: Servidor, t: number): void {
  if (t < FALLO || t > ARREGLADO + 1.6) return
  const [texto, tono] =
    t < LLEGA
      ? (['caído', ALARMA] as const)
      : t < ARREGLADO
        ? (['en ello', FAROL] as const)
        : (['resuelto', CORRECTO] as const)
  ctx.font = `700 15px ${FUENTE}`
  ctx.fillStyle = color(tono, 1)
  ctx.fillText(texto, s.x, s.y - s.alto - 20)
}

function chispas(ctx: Lienzo, s: Servidor, t: number): void {
  ctx.font = `12px ${FUENTE}`
  const cuadro = Math.floor(t * 12)
  for (let i = 0; i < 7; i++) {
    const vida = ((cuadro + i * 3) % 9) / 9
    const angulo = azar(i + Math.floor((cuadro + i * 3) / 9) * 17) * Math.PI * 2
    ctx.fillStyle = color(FAROL, 1.2 * (1 - vida))
    ctx.fillText(
      vida < 0.4 ? '*' : '.',
      s.x - 32 + Math.cos(angulo) * vida * 26,
      s.y - 74 + Math.sin(angulo) * vida * 20 + vida * vida * 16,
    )
  }
}

type Hueso = { a: Punto; b: Punto; radio: number; tono: RGB }

function figura(ctx: Lienzo, pies: Punto, t: number, andando: boolean): void {
  // Cuerpo hecho de "huesos" con grosor. Cada celda mira qué hueso tiene más cerca
  // y elige el símbolo según cuánta luz le da.
  const fase = andando ? t * 2 * Math.PI * 1.3 : 0
  const bote = andando ? Math.abs(Math.cos(fase)) * 2.5 : 0
  const girar = (o: Punto, largo: number, ang: number): Punto => ({
    x: o.x + Math.sin(ang) * largo,
    y: o.y + Math.cos(ang) * largo,
  })

  const cadera = { x: pies.x, y: pies.y - 58 - bote }
  const hombro = { x: pies.x + 4, y: cadera.y - 38 }
  const cabeza = { x: hombro.x + 3, y: hombro.y - 18 }

  const pierna = (f: number, tono: RGB): Hueso[] => {
    const muslo = andando ? Math.sin(f) * 0.55 : 0.12
    const flexion = andando ? 0.15 + 0.75 * Math.max(0, Math.cos(f)) : 0.05
    const rodilla = girar(cadera, 29, muslo)
    const pie = girar(rodilla, 29, muslo - flexion)
    return [
      { a: cadera, b: rodilla, radio: 7, tono },
      { a: rodilla, b: pie, radio: 5.4, tono },
      { a: pie, b: { x: pie.x + 6, y: pie.y }, radio: 3.6, tono },
    ]
  }

  // Un brazo lleva el farol; el otro se balancea o trabaja en el servidor.
  const codoFarol = girar(hombro, 17, 0.5)
  const manoFarol = girar(codoFarol, 16, 1.25 + (andando ? Math.sin(fase) * 0.08 : 0))
  const libre = andando ? -Math.sin(fase) * 0.6 : 1.5
  const codoLibre = girar(hombro, 17, libre)
  const manoLibre = girar(codoLibre, 17, andando ? libre + 0.5 : 1.75 + Math.sin(t * 14) * 0.12)

  const ropa: RGB = [150, 164, 205]
  const lejos: RGB = [84, 96, 134]
  const piel: RGB = [232, 190, 160]
  const huesos: Hueso[] = [
    ...pierna(fase + Math.PI, lejos),
    { a: hombro, b: codoLibre, radio: 4.6, tono: lejos },
    { a: codoLibre, b: manoLibre, radio: 4, tono: lejos },
    { a: { x: hombro.x - 13, y: hombro.y + 4 }, b: { x: cadera.x - 13, y: cadera.y - 8 }, radio: 8.5, tono: [186, 112, 66] },
    ...pierna(fase, ropa),
    { a: { x: hombro.x, y: hombro.y + 3 }, b: cadera, radio: 11, tono: ropa },
    { a: cabeza, b: { x: cabeza.x + 1, y: cabeza.y + 2 }, radio: 10, tono: piel },
    { a: { x: cabeza.x - 5, y: cabeza.y - 6 }, b: { x: cabeza.x + 5, y: cabeza.y - 6 }, radio: 5.5, tono: [208, 92, 66] },
    { a: { x: cabeza.x + 6, y: cabeza.y - 4 }, b: { x: cabeza.x + 13, y: cabeza.y - 3 }, radio: 2, tono: [208, 92, 66] },
    { a: hombro, b: codoFarol, radio: 4.8, tono: ropa },
    { a: codoFarol, b: manoFarol, radio: 4.2, tono: ropa },
  ]

  const cw = 3.4
  const ch = 5
  ctx.font = `700 7px ${FUENTE}`
  for (let y = cabeza.y - 18; y < pies.y + 6; y += ch) {
    for (let x = pies.x - 34; x < pies.x + 48; x += cw) {
      // El último hueso de la lista está delante de los demás.
      let elegido: { h: Hueso; nx: number; ny: number; d: number } | null = null
      for (const h of huesos) {
        const dx = h.b.x - h.a.x
        const dy = h.b.y - h.a.y
        const u = limitar(((x - h.a.x) * dx + (y - h.a.y) * dy) / (dx * dx + dy * dy || 1))
        const nx = (x - h.a.x - dx * u) / h.radio
        const ny = (y - h.a.y - dy * u) / h.radio
        const d = Math.hypot(nx, ny)
        if (d <= 1) elegido = { h, nx, ny, d }
      }
      if (!elegido) continue
      const { h, nx, ny, d } = elegido
      const deLuna = Math.max(0, nx * 0.45 - ny * 0.75)
      const haciaFarol = Math.hypot(x - manoFarol.x, y - manoFarol.y - 14) / 46
      const deFarol = Math.exp(-haciaFarol * haciaFarol) * (0.5 + 0.5 * limitar(nx + 0.6))
      const brillo = 0.5 + 0.5 * deLuna + 0.6 * deFarol - 0.3 * d * d
      ctx.fillStyle = color(sumar(h.tono, FAROL, deFarol * 0.55), brillo + 0.08)
      ctx.fillText(TINTA[Math.floor(limitar(0.5 + brillo * 0.5) * (TINTA.length - 1))], x, y)
    }
  }

  // El farol, con un halo que tiembla un poco.
  const luz = { x: manoFarol.x + 1, y: manoFarol.y + 15 }
  const temblor = 0.9 + 0.1 * Math.sin(t * Math.PI * 6)
  ctx.font = `8px ${FUENTE}`
  for (let y = -16; y <= 16; y += 6.5) {
    for (let x = -18; x <= 18; x += 4.5) {
      const d = Math.hypot(x, y) / 18
      if (d > 1) continue
      ctx.fillStyle = color(FAROL, (1 - d) * 0.9 * temblor)
      ctx.fillText(d < 0.6 ? '*' : '.', luz.x + x, luz.y + y)
    }
  }
  ctx.font = `700 13px ${FUENTE}`
  ctx.fillStyle = color([255, 236, 196], 1.2)
  ctx.fillText('0', luz.x, luz.y)
  ctx.fillStyle = color(FAROL, 0.9)
  ctx.fillText('n', luz.x, luz.y - 9)
}

export function dibujarCierre(ctx: Lienzo, ancho: number, alto: number, segundo: number): void {
  const t = ((segundo % DURACION) + DURACION) % DURACION
  const giro = (2 * Math.PI * t) / DURACION // una vuelta por bucle
  const orilla = alto * 0.26

  ctx.fillStyle = color(NOCHE, 1)
  ctx.fillRect(0, 0, ancho, alto)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  hierba(ctx, ancho, 4, orilla, t, [])

  // El agua: rizos que se encienden y se apagan.
  ctx.font = `10px ${FUENTE}`
  for (let y = orilla + 6, fila = 0; y < alto + 6; y += 8, fila++) {
    for (let x = 0; x < ancho; x += 6) {
      const onda = Math.sin(x * 0.045 + fila * 1.7 + giro * 2) + Math.sin(x * 0.019 - fila * 0.9 - giro)
      const n = azar(fila * 997 + x)
      if (onda < 0.55 || n < 0.25) continue
      ctx.fillStyle = color(PIEDRA, 0.14 + 0.16 * (onda - 0.55) + 0.1 * n)
      ctx.fillText(n > 0.8 ? '~' : '-', x, y)
    }
  }

  // El reflejo de la luna: cada fila se desplaza con el rizo que le toca.
  const radio = 40
  const cy = orilla + 58
  ctx.font = `8px ${FUENTE}`
  for (let y = -radio; y <= radio; y += 6) {
    const lejos = (y + radio) / (2 * radio)
    const rizo = Math.sin(y * 0.28 + giro * 3) * (1.5 + 7 * lejos)
    for (let x = -radio; x <= radio; x += 4.6) {
      if (Math.hypot(x, y) > radio) continue
      if (azar(Math.round(y * 3) + Math.round(x / 14) * 7 + Math.floor(t * 3) * 0.01) < 0.22 * lejos) continue
      const brillo = brilloLuna(x, -y, radio) * (0.95 - 0.4 * lejos)
      ctx.fillStyle = color(LUNA, brillo)
      ctx.fillText(TINTA[Math.floor(limitar(brillo) * (TINTA.length - 1))], ancho / 2 + x * 1.15 + rizo, cy + y)
    }
  }

  // Las luces de los servidores, estiradas en el agua.
  ctx.font = `10px ${FUENTE}`
  ;[0.12, 0.27, 0.73, 0.88].forEach((sitio, i) => {
    for (let k = 0; k < 7; k++) {
      const vaiven = Math.sin(k * 1.3 + giro * 3 + i) * (1 + k * 0.9)
      const brillo = (0.75 - k * 0.1) * (0.75 + 0.25 * Math.sin(giro * 4 + k + i * 2))
      ctx.fillStyle = color(CORRECTO, brillo)
      ctx.fillText(k % 2 ? '-' : '=', ancho * sitio + vaiven, orilla + 12 + k * 9)
    }
  })
}
