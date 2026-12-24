// Graba una escena en un GIF, sin abrir ningún navegador. Necesita ffmpeg.
//
//   npm run portada
//   npm run cierre
//   node grabar.ts portada prueba.png 1000 340 5.6     (solo el segundo 5,6)

import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import wawoff2 from 'wawoff2'
import { DURACION, dibujarCierre, dibujarPortada, FUENTE, type Lienzo } from './escena.ts'

const CUADROS_POR_SEGUNDO = 12
const [escena, salida, w, h, segundo] = process.argv.slice(2)
const ancho = Number(w)
const alto = Number(h)
const dibujar = escena === 'cierre' ? dibujarCierre : dibujarPortada

// El lienzo de Node no abre WOFF2, así que se descomprime antes.
for (const peso of [400, 700]) {
  const ruta = `./node_modules/@fontsource/iosevka/files/iosevka-latin-${peso}-normal.woff2`
  const fuente = await wawoff2.decompress(readFileSync(new URL(ruta, import.meta.url)))
  if (!GlobalFonts.register(Buffer.from(fuente), FUENTE)) throw new Error(`No carga ${ruta}`)
}

const lienzo = createCanvas(ancho, alto)
const ctx = lienzo.getContext('2d') as unknown as Lienzo

if (segundo !== undefined) {
  dibujar(ctx, ancho, alto, Number(segundo))
  writeFileSync(salida, lienzo.toBuffer('image/png'))
} else {
  const filtro =
    'split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none:diff_mode=rectangle'
  const entrada = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ancho}x${alto}`, '-r', `${CUADROS_POR_SEGUNDO}`, '-i', '-']
  const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', ...entrada, '-vf', filtro, '-loop', '0', salida], {
    stdio: ['pipe', 'inherit', 'inherit'],
  })
  for (let i = 0; i < DURACION * CUADROS_POR_SEGUNDO; i++) {
    dibujar(ctx, ancho, alto, i / CUADROS_POR_SEGUNDO)
    const listo = ffmpeg.stdin.write(Buffer.from(lienzo.data()))
    if (!listo) await new Promise((seguir) => ffmpeg.stdin.once('drain', seguir))
  }
  ffmpeg.stdin.end()
  await new Promise((seguir) => ffmpeg.once('close', seguir))
}
