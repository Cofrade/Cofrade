// Graba una escena cuadro a cuadro y la guarda como WebP animado. Necesita ffmpeg y una
// tarjeta gráfica (sin ella funciona, pero tarda bastante más).
//
//   npm run portada
//   npm run cierre

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { buildSync } from 'esbuild'

const SEGUNDOS = 10
const POR_SEGUNDO = 10
const [salida, ancho, alto, opciones = ''] = process.argv.slice(2)

buildSync({ entryPoints: ['pagina.js'], bundle: true, outfile: 'paquete.js', logLevel: 'warning' })

const tipos = { html: 'text/html', js: 'text/javascript', woff2: 'font/woff2' }
const servidor = createServer((peticion, respuesta) => {
  try {
    const archivo = '.' + new URL(peticion.url, 'http://x').pathname
    respuesta.setHeader('content-type', tipos[archivo.split('.').pop()] ?? 'text/plain')
    respuesta.end(readFileSync(archivo))
  } catch {
    respuesta.writeHead(404).end()
  }
}).listen(0, '127.0.0.1')

const navegador = await chromium.launch({
  channel: 'chromium',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
})
const carpeta = mkdtempSync(join(tmpdir(), 'escena-'))
try {
  const pagina = await navegador.newPage()
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/pagina.html?ancho=${ancho}&alto=${alto}&${opciones}`)
  await pagina.waitForFunction(() => window.dibujar || window.fallo)
  const fallo = await pagina.evaluate(() => window.fallo)
  if (fallo) throw new Error(fallo)

  for (let i = 0; i < SEGUNDOS * POR_SEGUNDO; i++) {
    const png = await pagina.evaluate((segundo) => {
      window.dibujar(segundo)
      return document.querySelector('canvas').toDataURL('image/png').split(',')[1]
    }, i / POR_SEGUNDO)
    writeFileSync(join(carpeta, `${String(i).padStart(3, '0')}.png`), Buffer.from(png, 'base64'))
  }
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-framerate', String(POR_SEGUNDO), '-i', join(carpeta, '%03d.png'),
    '-vf', 'scale=1280:-2:flags=lanczos', '-c:v', 'libwebp_anim', '-quality', '50', '-compression_level', '5',
    '-loop', '0', salida,
  ])
} finally {
  await navegador.close()
  servidor.close()
  rmSync(carpeta, { recursive: true })
}
