import { crear } from './escena.js'

const opciones = new URLSearchParams(location.search)
const lienzo = document.querySelector('canvas')
const ancho = Number(opciones.get('ancho')),
  alto = Number(opciones.get('alto'))
lienzo.width = ancho
lienzo.height = alto

crear(lienzo, ancho, alto, { nombre: opciones.get('nombre') ?? '', cierre: opciones.has('cierre') }).then(
  (dibujar) => {
    window.dibujar = dibujar
  },
  (error) => {
    window.fallo = String(error.stack ?? error)
  },
)
