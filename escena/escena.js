// Guardia de noche: un prado visto desde arriba, dibujado con letras y trazos.
//
// Cómo se hace cada cuadro:
//   1. Una escena sencilla (cajas, rocas, una persona) se ilumina con la luna y un farol.
//   2. Un shader la divide en casillas y cambia cada una por una letra: cuanta más luz,
//      más tinta. Las letras están ordenadas midiendo los píxeles que ocupan.
//   3. La hierba son unos 38.000 trazos sueltos. Cada uno recibe su luz y su sombra.
//   4. Se juntan las capas y se añade el resplandor de las luces.
//
// Con el mismo segundo sale siempre el mismo dibujo, así que el final enlaza con el
// principio. La idea del estilo viene de los vídeos de @ansenjeo.

import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

export const DURACION = 10
const OBJ = 0,
  FIG = 1,
  HIERBA_DETRAS = 2,
  HIERBA_DELANTE = 3
const Z_CAMINO = 1.95,
  INCLINA = 0.7,
  ESTIRA = 1 / Math.cos(INCLINA) // vista plana desde arriba; lo que está de pie se estira para no verse aplastado

const azar = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
const orillaPortada = (x) =>
  3.75 + 0.035 * Math.max(0, x + 3) ** 1.65 + 0.4 * Math.sin(x * 0.42 + 0.9) + 0.2 * Math.sin(x * 1.3) + 0.08 * Math.sin(x * 3.7)

const orillaCierre = (x) => 4.35 + 0.22 * Math.sin(x * 0.5 + 2) + 0.12 * Math.sin(x * 1.6) + 0.06 * Math.sin(x * 4.1)

export async function crear(canvas, W, H, { nombre = '', cierre = false } = {}) {
  const orilla = cierre ? orillaCierre : orillaPortada
  await Promise.all([document.fonts.load('700 40px Iosevka'), document.fonts.load('400 40px Iosevka')])
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
  r.setSize(W, H, false)
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFShadowMap
  r.shadowMap.autoUpdate = false
  r.toneMapping = THREE.NoToneMapping

  const escena = new THREE.Scene()
  const ancho = 25,
    alto = (ancho * H) / W // metros que caben en la imagen
  const cam = new THREE.OrthographicCamera(-ancho / 2, ancho / 2, alto / 2, -alto / 2, 0.1, 80)
  cam.position.set(0, 30 * Math.sin(INCLINA), 30 * Math.cos(INCLINA))
  cam.lookAt(0, 0, 0)
  if (cierre) cam.position.z += 6.35 // se asoma al lago
  cam.updateMatrixWorld()
  const en = (o, capa) => {
    o.traverse((x) => x.layers.set(capa))
    return o
  }

  // ---- luces
  const luna = new THREE.DirectionalLight(0xdfe7ff, 2.7)
  luna.position.set(-6, 9, 3.5)
  luna.castShadow = true
  luna.shadow.mapSize.set(2048, 2048)
  Object.assign(luna.shadow.camera, { left: -17, right: 17, top: 13, bottom: -13, near: 1, far: 50 })
  luna.shadow.bias = -0.0006
  const relleno = new THREE.HemisphereLight(0x4a5f8c, 0x0a1018, 0.42)
  const farol = new THREE.PointLight(0xff9436, 5, 7.5, 1.5)
  farol.castShadow = true
  farol.shadow.mapSize.set(1024, 1024)
  farol.shadow.bias = -0.004
  farol.shadow.camera.near = 0.12
  const alarma = new THREE.PointLight(0xff2a1a, 0, 6, 1.6)
  for (const l of [luna, relleno, farol, alarma]) {
    l.layers.enableAll()
    escena.add(l)
  }

  // ---- suelo, montes y pinos
  const suelo = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 40, 1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x0b1a16 }),
  )
  suelo.position.z = -22.9
  suelo.receiveShadow = true
  escena.add(suelo)
  const borde = new THREE.Shape()
  borde.moveTo(-18, -3)
  for (let x = -18; x <= 18; x += 0.2) borde.lineTo(x, orilla(x))
  borde.lineTo(18, -3)
  const playa = new THREE.Mesh(
    new THREE.ShapeGeometry(borde).rotateX(Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x0b1a16, side: THREE.DoubleSide }),
  )
  playa.receiveShadow = true
  escena.add(playa)

  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    v = new THREE.Vector3(),
    e = new THREE.Vector3()
  const roca = new THREE.MeshStandardMaterial({ color: 0xa9b2c8, roughness: 0.95, flatShading: true })
  for (const [x, z, t] of [
    [-11.9, 2.1, 0.8],
    [-8.6, 3.0, 0.5],
    [-7.7, 3.35, 0.28],
    [3.3, 3.1, 0.4],
    [6.6, 3.5, 0.62],
    [7.5, 3.9, 0.34],
    [11.6, 2.6, 0.8],
    [6.4, -6.2, 0.6],
    [-9.8, -6.4, 0.7],
  ]) {
    const g = new THREE.IcosahedronGeometry(t, 2),
      a = g.attributes.position
    for (let i = 0; i < a.count; i++) {
      const k = 0.82 + 0.3 * azar(Math.round(a.getX(i) * 90) + Math.round(a.getY(i) * 70) * 3 + Math.round(a.getZ(i) * 50) * 7)
      a.setXYZ(i, a.getX(i) * k * 1.15, a.getY(i) * k * ESTIRA, a.getZ(i) * k * 0.8)
    }
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, roca)
    m.position.set(x, t * 0.35, z)
    m.rotation.y = x
    m.castShadow = m.receiveShadow = true
    escena.add(m)
  }

  // ---- servidores: cuatro modelos, y algunos viejos con musgo
  const caratula = (modelo, musgo) => {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 320
    const g = c.getContext('2d')
    g.fillStyle = '#c3cbe0'
    g.fillRect(0, 0, 128, 320)
    const oscuro = '#10151f',
      claro = '#e9eeff',
      medio = '#56607e'
    if (modelo === 0)
      for (let f = 0; f < 8; f++) {
        const y = 12 + f * 38
        g.fillStyle = oscuro
        g.fillRect(9, y, 110, 30)
        g.fillStyle = claro
        g.fillRect(9, y, 110, 5)
        g.fillStyle = medio
        for (let k = 0; k < 5; k++) g.fillRect(16 + k * 14, y + 12, 8, 12)
      }
    if (modelo === 1)
      for (let f = 0; f < 6; f++)
        for (let k = 0; k < 4; k++) {
          g.fillStyle = oscuro
          g.fillRect(10 + k * 28, 14 + f * 50, 24, 43)
          g.fillStyle = claro
          g.fillRect(14 + k * 28, 18 + f * 50, 16, 6)
        }
    if (modelo === 2) {
      g.fillStyle = oscuro
      g.fillRect(9, 12, 110, 296)
      g.fillStyle = medio
      for (let f = 0; f < 15; f++) for (let k = 0; k < 6; k++) if ((f + k) % 2) g.fillRect(12 + k * 17, 16 + f * 19.4, 15, 16)
    }
    if (modelo === 3) {
      for (let f = 0; f < 3; f++) {
        g.fillStyle = oscuro
        g.fillRect(9, 12 + f * 34, 110, 26)
        g.fillStyle = claro
        for (let k = 0; k < 8; k++) g.fillRect(14 + k * 13, 20 + f * 34, 8, 9)
      }
      g.fillStyle = oscuro
      g.fillRect(9, 118, 110, 190)
      g.fillStyle = medio
      for (let f = 0; f < 4; f++) g.fillRect(16, 130 + f * 45, 96, 26)
    }
    if (musgo)
      for (let i = 0; i < 260; i++) {
        const y = 320 - 210 * azar(i * 1.7 + musgo) ** 2.2,
          x = 128 * azar(i + musgo)
        g.fillStyle = ['#3f7d52', '#2f6544', '#5a9a63'][i % 3]
        g.fillRect(x, y, 13, 9)
      }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  // x, z, giro, alto, ancho, modelo, musgo, tumbado
  const sitios = (
    cierre
      ? [
          [-8.2, 2.7, 0, 2.0, 1.0, 0, 0, 0],
          [-6.3, 2.5, 0, 1.5, 1.1, 3, 0, 0],
          [6.9, 2.6, 0, 2.1, 1.0, 1, 0, 0],
          [9.4, 2.7, 0, 1.6, 1.0, 0, 0, 0],
        ]
      : nombre
        ? [
            [nombre.includes(' ') ? -1.12 : -5.35, 0.35, 0, 2.15, 1.0, 0, 0, 0],
            [-10.9, -0.6, 0.14, 2.0, 1.05, 1, 0, 0],
            [-9.6, -4.9, 0.1, 2.3, 0.9, 2, 5, 0],
            [nombre.includes(' ') ? 9.6 : 8.3, -0.2, -0.12, 1.85, 1.1, 3, 0, 0],
            [11.6, -3.0, -0.2, 2.3, 0.95, 0, 0, 0],
            [-6.0, -6.3, 0.08, 2.2, 1.0, 3, 0, 0],
            [6.3, -6.0, -0.1, 2.2, 1.0, 1, 0, 0],
            [0.4, -6.5, 0, 2.2, 1.0, 0, 9, 0],
            [-12.2, -3.6, 0.2, 1.7, 1.0, 1, 7, 0.16],
          ]
        : [
            [1.5, 0.35, -0.04, 2.15, 1.0, 0, 0, 0],
            [-10.9, -0.7, 0.16, 2.0, 1.05, 1, 0, 0],
            [-7.7, -4.5, 0.1, 2.35, 0.9, 2, 5, 0],
            [-5.3, -0.9, 0.08, 1.8, 1.2, 3, 0, 0],
            [-2.0, -4.9, 0.02, 2.2, 1.0, 1, 0, 0],
            [4.4, -4.0, -0.06, 2.3, 0.95, 0, 0, 0],
            [6.4, -0.7, -0.1, 1.7, 1.0, 1, 7, -0.2],
            [9.3, -4.4, -0.14, 2.2, 1.1, 3, 0, 0],
            [11.4, -0.4, -0.2, 2.1, 0.95, 2, 0, 0],
            [-12.0, -5.2, 0.2, 2.1, 1.0, 0, 9, 0],
          ]
  ).map(([x, z, g, h, a, m, mu, tu]) => ({ x, z, giro: g, alto: h * ESTIRA, ancho: a, modelo: m, musgo: mu, tumbado: tu }))
  const AVERIADO = 0
  const leds = []
  sitios.forEach((d, i) => {
    const g = new THREE.Group()
    g.position.set(d.x, 0, d.z)
    g.rotation.set(0, d.giro, d.tumbado)
    const lado = new THREE.MeshStandardMaterial({ color: d.musgo ? 0x7d9c83 : 0xa7b1cb, roughness: 0.9 })
    const caja = new THREE.Mesh(new THREE.BoxGeometry(d.ancho, d.alto, 0.75), [
      lado,
      lado,
      lado,
      lado,
      new THREE.MeshStandardMaterial({ map: caratula(d.modelo, d.musgo), roughness: 0.85 }),
      lado,
    ])
    caja.position.y = d.alto / 2
    caja.castShadow = caja.receiveShadow = true
    g.add(caja)
    if (!d.tumbado)
      for (let f = 0; f < 6; f++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.03), new THREE.MeshBasicMaterial({ color: 0x55ff99 }))
        led.position.set(d.ancho * 0.36, d.alto * (0.9 - f * 0.15), 0.385)
        led.userData = { i, f }
        leds.push(led)
        g.add(led)
      }
    escena.add(g)
  })
  const roto = new THREE.Vector3(sitios[AVERIADO].x, 0, sitios[AVERIADO].z),
    altoRoto = sitios[AVERIADO].alto
  alarma.position.set(roto.x, 1.3, roto.z + 1.0)

  // ---- cables de un servidor a otro, con datos que viajan por ellos
  const datos = []
  const tendidos = cierre
    ? []
    : nombre
      ? [
          [3, 4],
          [2, 5],
          [5, 7],
          [7, 6],
        ]
      : [
          [1, 3],
          [3, 0],
          [0, 8],
          [9, 2],
          [2, 4],
          [4, 5],
          [5, 7],
        ]
  tendidos.forEach(([a, b], n) => {
    const A = sitios[a],
      B = sitios[b]
    const p0 = new THREE.Vector3(A.x + A.ancho / 2, A.alto * 0.93, A.z),
      p1 = new THREE.Vector3(B.x - B.ancho / 2, B.alto * 0.93, B.z)
    const cuelga = nombre && a + b < 4 ? 0.12 : 0.2
    const c = new THREE.CatmullRomCurve3(
      [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) =>
        p0
          .clone()
          .lerp(p1, u)
          .add(new THREE.Vector3(0, -4 * u * (1 - u) * p0.distanceTo(p1) * cuelga, 0)),
      ),
    )
    const tubo = new THREE.Mesh(new THREE.TubeGeometry(c, 60, 0.018, 5), new THREE.MeshLambertMaterial({ color: 0x8c98b8 }))
    escena.add(en(tubo, HIERBA_DETRAS))
    const punto = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial())
    escena.add(en(punto, HIERBA_DELANTE))
    datos.push({ c, punto, n, corta: a === AVERIADO || b === AVERIADO })
  })

  // ---- agua: refleja la escena de verdad y la ondula
  const agua = new Reflector(new THREE.PlaneGeometry(44, 12), {
    textureWidth: W,
    textureHeight: H,
    clipBias: 0.001,
    shader: {
      name: 'agua',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        t: { value: 0 },
        luna: { value: cierre ? new THREE.Vector3(0, 4.3, 1.02) : new THREE.Vector3(-7.4, 3.72, 0.8) },
      },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 p;
        void main(){ vUv = textureMatrix * vec4(position,1.); p = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float t; uniform vec3 luna; varying vec4 vUv; varying vec3 p;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){return n(p)*.5+n(p*2.03+7.)*.27+n(p*4.1+3.)*.15+n(p*8.3)*.08;}
        void main(){
          float a = 6.28318*t/10.;
          float o = sin(p.z*7.+a*3.+sin(p.x*1.1)*1.5)*.5 + sin(p.z*13.-a*4.+p.x*1.7)*.3 + sin(p.x*2.3+p.z*4.+a*2.)*.3;
          vec4 u = vUv; u.x += o*.0022*u.w; u.y += o*.0022*u.w;
          vec3 c = texture2DProj(tDiffuse,u).rgb*vec3(.62,.70,.86);
          vec2 s = vec2(p.x, p.z*.644) + vec2(o*.05, o*.02);
          vec2 l = (s - luna.xy)/luna.z; float d = length(l), z = sqrt(max(0.,1.-d*d));
          float mar = smoothstep(.42,.62,fb(l*1.7+3.2)), cr = fb(l*6.+9.);
          float disco = smoothstep(1.,.965,d);
          vec3 cara = vec3(.80,.87,1.)*(.86-.66*mar)*pow(.35+cr,1.6)*(.45+.55*z);
          float nube = smoothstep(.50,.80,fb(vec2(s.x*.42+cos(a)*.10, s.y*1.25+sin(a)*.10)+11.));
          vec3 cielo = vec3(.33,.40,.55)*nube*(.16+.6*exp(-d*.75)) + vec3(.10,.15,.26)*exp(-max(d-1.,0.)*1.9)*.30;
          cielo = mix(cielo, cara*1.45, disco*(1.-nube*.75));
          // estrellas que titilan y anillos que se abren en el agua
          vec2 ce = floor(s*vec2(9.,7.)); float es = h(ce*.37+2.);
          if (es > .990) cielo += vec3(.55,.66,.85)*(.35+.65*(.5+.5*sin(a*(1.+floor(es*400.-393.))+es*700.)))*step(length(fract(s*vec2(9.,7.))-.5),.34);
          for (int i=0;i<4;i++){ float fi=float(i); float v=fract(t/5.+fi*.27+.1); vec2 k=vec2(-10.4+fi*3.35, 3.95+.35*sin(fi*2.3)); float q=length((s-k)*vec2(1.,1.9)); cielo += vec3(.45,.58,.80)*smoothstep(.055,.0,abs(q-v*1.15))*(1.-v)*.75; }
          c /= 1. + max(c.r,max(c.g,c.b))*.55;
          float tapa = clamp(max(c.r,max(c.g,c.b))*5.,0.,1.);
          gl_FragColor = vec4(mix(cielo, c, tapa) + vec3(.003,.006,.014), 1.);
        }`,
    },
  })
  agua.getReflectionCamera(cam).layers.set(OBJ)
  agua.getReflectionCamera(cam).layers.enable(FIG)
  agua.getReflectionCamera(cam).layers.enable(HIERBA_DELANTE)
  agua.rotation.x = -Math.PI / 2
  agua.position.set(0, -0.06, 8.4)
  escena.add(agua)

  // ---- el nombre: un dibujo que dice, para cada punto del prado, si toca letra
  const LETRAS = { x0: -9.4, x1: 9.4, abajo: 0.72, alto: 2.05 }
  const plano = document.createElement('canvas')
  plano.width = 1880
  plano.height = 205
  const pg = plano.getContext('2d', { willReadFrequently: true })
  if (nombre) {
    const [uno, dos] = nombre.split(' ')
    pg.fillStyle = '#fff'
    pg.font = '700 262px Iosevka'
    pg.textBaseline = 'alphabetic'
    if (!dos) {
      pg.fillText(uno, 545, 197, 1010)
    }
    const hueco = 830
    if (dos) {
      pg.textAlign = 'right'
      pg.fillText(uno, hueco - 78, 197, 700)
      pg.textAlign = 'left'
      pg.fillText(dos, hueco + 78, 197, 940)
    }
  }
  const tinta = pg.getImageData(0, 0, plano.width, plano.height).data
  const enLetra = (x, z) => {
    if (!nombre) return 0
    const u = Math.floor(((x - LETRAS.x0) / (LETRAS.x1 - LETRAS.x0)) * plano.width),
      w = Math.floor((1 - (-z * Math.sin(INCLINA) - LETRAS.abajo) / LETRAS.alto) * plano.height)
    return u < 0 || w < 0 || u >= plano.width || w >= plano.height ? 0 : tinta[(w * plano.width + u) * 4 + 3] / 255
  }

  // ---- hierba: decenas de miles de trazos, cada uno con su luz y su sombra
  const uTiempo = { value: 0 },
    uPies = { value: new THREE.Vector3() }
  function hierba(desde, hasta, cuantas, capa, soloLetras = false) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 3).translate(0, 0.5, 0)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (1 - 0.55 * pos.getY(i)))
    const nor = geo.attributes.normal
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 0.8, 0.6)
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = uTiempo
      s.uniforms.uPies = uPies
      s.vertexShader =
        'uniform float uT; uniform vec3 uPies; varying float vAlto; varying vec3 vR;\n' +
        s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,.8,.6);').replace(
          '#include <begin_vertex>',
          `
          vec3 transformed = vec3(position); vAlto = position.y;
          vec3 raiz = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]);
          vR = raiz; float fase = 6.28318*uT/10.;
          float frente = raiz.x*.2136 + raiz.z*.09 + sin(raiz.z*.7)*.35 - fase; float racha = pow(max(0., cos(frente)), 14.) * (1.1 + .35*sin(raiz.x*1.3 - raiz.z*.8));
          vec2 huye = raiz.xz - uPies.xz; float cerca = exp(-dot(huye,huye)*5.);
          float curva = position.y*position.y;
          float ancho = length(instanceMatrix[0].xyz), alto = length(instanceMatrix[1].xyz);
          transformed.x += mix(position.y, curva, .35) * (racha*.5 + sign(huye.x+.001)*cerca*1.3) * alto / ancho;`,
        )
      s.fragmentShader =
        `varying float vAlto; varying vec3 vR; uniform float uT;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        \n` +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          'float nubes = n(vR.xz*.30)*.65+n(vR.xz*.85+4.)*.35; outgoingLight *= mix(.45, 1.2, vAlto) * mix(.42, 1.22, smoothstep(.25,.75,nubes)) * mix(.55, 1., smoothstep(-8., -1.5, vR.z));\n#include <opaque_fragment>',
        )
    }
    const malla = new THREE.InstancedMesh(geo, mat, cuantas)
    const tono = new THREE.Color()
    let n = 0
    for (let i = 0; n < cuantas && i < cuantas * (soloLetras ? 14 : 4); i++) {
      const x = (azar(i * 3.1 + desde) - 0.5) * 30,
        z = desde + (hasta - desde) * azar(i * 1.7 + 5 + desde)
      if (z > orilla(x) - 0.03) continue
      const letra = enLetra(x, z) > 0.5
      if (soloLetras && !letra) continue
      const alto = (letra ? 0.17 : 0.27) + (letra ? 0.1 : 0.27) * azar(i + 0.21),
        ancho = (letra ? 0.029 : 0.023) * (0.8 + 0.5 * azar(i + 0.77)) * (1600 / W)
      q.setFromEuler(new THREE.Euler(0, 0, (azar(i + 0.43) - 0.5) * (letra ? 1.1 : 2.5)))
      malla.setMatrixAt(n, m4.compose(v.set(x, 0, z), q, e.set(ancho, alto, 1)))
      const k = azar(i + 0.9)
      tono.setHSL(0.365 + 0.055 * k, 0.4 + 0.16 * azar(i + 0.13), 0.05 + 0.2 * azar(i + 0.57) ** 1.6)
      if (k > 0.988) tono.set(0x9fb0c4)
      if (letra) tono.setHSL(0.375 + 0.04 * k, 0.34, 0.2 + 0.36 * azar(i + 0.57) ** 1.3)
      malla.setColorAt(n++, tono)
    }
    malla.count = n
    malla.receiveShadow = true
    malla.frustumCulled = false
    escena.add(en(malla, capa))
  }
  hierba(-10.5, Z_CAMINO, 31000, HIERBA_DETRAS)
  hierba(Z_CAMINO, 7.4, 7600, HIERBA_DELANTE)
  if (nombre) hierba(-4.6, -0.9, 15000, HIERBA_DETRAS, true)

  // ---- flores: letras sueltas entre la hierba
  for (const [letra, cuantas, semilla] of [
    ['o', 130, 3],
    ['*', 170, 8],
  ]) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')
    g.font = '700 72px Iosevka'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#fff'
    g.fillText(letra, 32, letra === '*' ? 40 : 28)
    const malla = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.17, 0.17),
      new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(c), transparent: true, alphaTest: 0.3, color: 0xe6ecff }),
      cuantas,
    )
    q.setFromEuler(new THREE.Euler(-INCLINA, 0, 0))
    let n = 0
    for (let i = 0; n < cuantas; i++) {
      const grupo = Math.floor(azar(i + semilla) * 34),
        x = (azar(grupo * 5.1) - 0.5) * 28 + (azar(i * 1.3 + semilla) - 0.5) * 1.7,
        z = -8.5 + azar(grupo * 2.7 + 1) * 12.5 + (azar(i * 2.1 + semilla) - 0.5) * 1.2
      if (z > orilla(x) - 0.2 || (nombre && Math.abs(x) < 9.6 && z < -0.7 && z > -4.8)) continue
      malla.setMatrixAt(n++, m4.compose(v.set(x, 0.24, z), q, e.set(1, 1, 1)))
    }
    malla.receiveShadow = true
    escena.add(en(malla, HIERBA_DETRAS))
  }

  // ---- la persona de guardia
  const fig = new THREE.Group()
  const tela = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r })
  const ropa = tela(0xd4dcf2),
    pantalon = tela(0x59627a),
    piel = tela(0xe6b795),
    gorra = tela(0xc23f2b),
    bolsa = tela(0x8a4f2a),
    bota = tela(0x1f2640),
    banda = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.95, 0.35) })
  const hueso = (radio, largo, mat, padre, y = 0) => {
    const g = new THREE.Group()
    g.position.y = y
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(radio, largo, 6, 14), mat)
    c.position.y = -largo / 2
    c.castShadow = c.receiveShadow = true
    g.add(c)
    padre.add(g)
    return g
  }
  const cadera = new THREE.Group()
  fig.add(cadera)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 8, 18), ropa)
  torso.position.y = 0.36
  torso.scale.z = 0.8
  torso.castShadow = torso.receiveShadow = true
  cadera.add(torso)
  for (const y of [0.24, 0.42]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.178, 0.035, 18, 1, true), banda)
    b.position.y = y
    b.scale.z = 0.82
    cadera.add(b)
  }
  const mochila = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.2, 6, 14), bolsa)
  mochila.position.set(-0.23, 0.42, 0)
  mochila.castShadow = true
  cadera.add(mochila)
  const cabeza = new THREE.Group()
  cabeza.position.set(0.05, 0.84, 0)
  cadera.add(cabeza)
  const cara = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), piel)
  cara.castShadow = true
  cabeza.add(cara)
  const copa = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, 7, 0, 1.5), gorra)
  copa.position.y = 0.03
  copa.castShadow = true
  cabeza.add(copa)
  const visera = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.2), gorra)
  visera.position.set(0.17, 0.045, 0)
  cabeza.add(visera)
  const pierna = (z) => {
    const m = hueso(0.085, 0.36, pantalon, cadera, 0.02)
    m.position.z = z
    const p = hueso(0.068, 0.36, pantalon, m, -0.4)
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.12), bota)
    b.position.set(0.05, -0.42, 0)
    b.castShadow = true
    p.add(b)
    return [m, p]
  }
  const brazo = (z) => {
    const a = hueso(0.062, 0.24, ropa, cadera, 0.6)
    a.position.z = z
    const b = hueso(0.052, 0.24, ropa, a, -0.27)
    return [a, b]
  }
  const pA = pierna(0.09),
    pB = pierna(-0.09),
    bF = brazo(0.21),
    bL = brazo(-0.21)
  const lampara = new THREE.Group()
  bF[1].add(lampara)
  lampara.position.y = -0.3
  const vidrio = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.6, 1.0) }),
  )
  const tapa = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.06, 12), new THREE.MeshBasicMaterial({ color: 0x5a3a18 }))
  tapa.position.y = 0.09
  lampara.add(vidrio, tapa)
  fig.rotation.y = -0.32
  fig.scale.set(1.42, 1.42 * ESTIRA, 1.42)
  escena.add(en(fig, FIG))

  // ---- destinos de cada pasada
  const lienzo = (samples = 4) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples })
  const rtObj = lienzo(),
    rtFig = lienzo(),
    rtDet = lienzo(),
    rtDel = lienzo(),
    rtFin = lienzo(0)
  const tapar = new THREE.MeshBasicMaterial({ colorWrite: false })

  // ---- letras ordenadas por la tinta que gastan, con varias por nivel
  const NIVELES = 16,
    VARIAS = 8,
    cw = 24,
    ch = 40
  const atlas = (() => {
    const c = document.createElement('canvas')
    c.width = NIVELES * cw
    c.height = VARIAS * ch
    const g = c.getContext('2d', { willReadFrequently: true })
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#fff'
    const medir = (s, peso) => {
      g.clearRect(0, 0, cw, ch)
      g.font = `${peso} 38px Iosevka`
      g.fillText(s, cw / 2, ch / 2 + 1)
      const d = g.getImageData(0, 0, cw, ch).data
      let t = 0
      for (let i = 3; i < d.length; i += 4) t += d[i]
      return t
    }
    const lista = [...' .\'`,:;-~^_"!i+=*/|<>lvcrxzsuonaeqpdbwmk7215346890%$&#QOGDCUXHKNRBMW@']
      .map((s) => ({ s, t: medir(s, 700) }))
      .sort((a, b) => a.t - b.t)
    const max = lista.at(-1).t
    g.clearRect(0, 0, c.width, c.height)
    g.font = '700 38px Iosevka'
    for (let n = 1; n < NIVELES; n++) {
      const cerca = [...lista]
        .sort((a, b) => Math.abs(a.t / max - n / (NIVELES - 1)) - Math.abs(b.t / max - n / (NIVELES - 1)))
        .slice(0, VARIAS)
      cerca.forEach((l, k) => g.fillText(l.s, (n + 0.5) * cw, (k + 0.5) * ch + 1))
    }
    const t = new THREE.CanvasTexture(c)
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.anisotropy = 4
    t.flipY = false
    return t
  })()

  const componer = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        obj: { value: rtObj.texture },
        fig: { value: rtFig.texture },
        det: { value: rtDet.texture },
        del: { value: rtDel.texture },
        letras: { value: atlas },
        tam: { value: new THREE.Vector2(W, H) },
        t: { value: 0 },
        luz: { value: new THREE.Vector3() },
        rojo: { value: new THREE.Vector3() },
        rotulo: { value: null },
        marco: { value: new THREE.Vector4() },
      },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D obj,fig,det,del,letras,rotulo; uniform vec4 marco; uniform vec2 tam; uniform float t; uniform vec3 luz,rojo;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){return n(p)*.5+n(p*2.03+7.)*.27+n(p*4.1+3.)*.15+n(p*8.3)*.08;}
      float letra(vec2 px, vec2 celda, float nivel, float semilla){
        vec2 c=floor(px/celda), d=fract(px/celda); d.y=1.-d.y;
        float k=floor(h(c*.137+semilla)*8.);
        return texture2D(letras, vec2((nivel+clamp(d.x,.03,.97))/16., (k+clamp(d.y,.02,.98))/8.)).a; }
      vec4 media(sampler2D s, vec2 px, vec2 celda){ vec2 c=(floor(px/celda)+.5)*celda; vec2 o=celda*.25;
        return .25*(texture2D(s,(c+o)/tam)+texture2D(s,(c-o)/tam)+texture2D(s,(c+vec2(o.x,-o.y))/tam)+texture2D(s,(c+vec2(-o.x,o.y))/tam)); }
      vec3 enLetras(vec4 m, vec2 px, vec2 celda, float cuerpo, float gana){
        float L=max(m.r,max(m.g,m.b)); float nv=clamp(pow(L*gana,.85),0.,1.);
        float g=letra(px,celda,floor(nv*15.99),1.7);
        return m.rgb*cuerpo + m.rgb/max(L,1e-4)*pow(max(L,0.),.8)*1.55*g; }
      void main(){
        vec2 px=u*tam; float asp=tam.x/tam.y; float a=6.28318*t/10.;
        vec3 col=vec3(.003,.006,.010);
        vec4 o=media(obj,px,vec2(6.,9.));
        // objetos en letras
        col=mix(col, vec3(.003,.005,.011)+enLetras(o,px,vec2(6.,9.),.10,1.5), o.a);
        vec4 g1=texture2D(det,u); col=mix(col,g1.rgb*1.2,min(g1.a,1.));
        vec4 f=media(fig,px,vec2(3.,5.)); { float Lf=max(f.r,max(f.g,f.b)); f.rgb/=1.+Lf*.55; } col=mix(col, enLetras(f,px,vec2(3.,5.),.34,1.7), smoothstep(.2,.6,f.a));
        vec4 g2=texture2D(del,u); col=mix(col,g2.rgb*1.25,min(g2.a,1.));
        // el aire alrededor del farol y de la alarma se ilumina
        float df=length((u-luz.xy)*vec2(asp,1.)), dr=length((u-rojo.xy)*vec2(asp,1.));
        float polvo=.72+.5*fb(u*vec2(26.,12.)+vec2(cos(a),sin(a))*.5);
        col+=vec3(1.,.52,.18)*(exp(-df*24.)*.26+exp(-df*7.)*.05)*luz.z*polvo;
        col+=vec3(1.,.12,.06)*exp(-dr*9.)*.06*rojo.z*polvo;
        vec2 q=(u-marco.xy)/marco.zw; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 z=texture2D(rotulo,q); col=mix(col,z.rgb*1.5,z.a); }
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  )
  const comp = new EffectComposer(r, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }))
  comp.addPass(new TexturePass(rtFin.texture))
  comp.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.32, 0.5, 0.62))
  const revelar = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 u;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c=texture2D(tDiffuse,u).rgb*1.12; c=aces(c); c=pow(c,vec3(1./2.2));
        vec2 d=(u-.5)*vec2(1.05,1.25); c*=1.-.55*smoothstep(.30,.80,length(d));
        c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.12); gl_FragColor=vec4(c,1.); }`,
  })
  comp.addPass(revelar)

  // ---- rótulo sobre el servidor
  const letrero = document.createElement('canvas')
  letrero.width = 512
  letrero.height = 96
  const lg = letrero.getContext('2d')
  lg.textAlign = 'center'
  lg.textBaseline = 'middle'
  const txLetrero = new THREE.CanvasTexture(letrero)
  txLetrero.colorSpace = THREE.SRGBColorSpace
  componer.material.uniforms.rotulo.value = txLetrero
  let puesto = null
  const rotular = (texto, color) => {
    if (puesto === texto) return
    puesto = texto
    lg.clearRect(0, 0, 512, 96)
    lg.font = '700 64px Iosevka'
    lg.fillStyle = color
    lg.fillText(texto, 256, 50)
    txLetrero.needsUpdate = true
  }
  // ---- chispas
  const chispas = Array.from({ length: 16 }, () => {
    const c = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 6, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 0.8) }),
    )
    c.layers.set(HIERBA_DELANTE)
    escena.add(c)
    return c
  })

  // ---- la historia
  const parada = roto.x - 1.12,
    FALLO = nombre ? 0.4 : 0.8
  // con nombre, el paso es constante: el tiempo de llegada depende de dónde está el servidor
  const LLEGA = nombre ? (7.8 * (parada + 15.2)) / 30.4 : 4.6,
    ARREGLADO = nombre ? LLEGA + 2.2 : 6.8
  const w = new THREE.Vector3()
  function animar(t) {
    const andando = t < LLEGA || t >= ARREGLADO
    const x =
      t < LLEGA
        ? THREE.MathUtils.lerp(-15.2, parada, t / LLEGA)
        : t < ARREGLADO
          ? parada
          : THREE.MathUtils.lerp(parada, 15.2, (t - ARREGLADO) / (DURACION - ARREGLADO))
    const f = (x / 2.9) * 2 * Math.PI // la zancada depende de lo andado: los pies no patinan
    fig.position.set(x, 0, Z_CAMINO)
    fig.rotation.y = andando ? -0.32 : 0.35
    const paso = (m, p, s) => {
      const a = f + s
      m.rotation.z = andando ? 0.08 + Math.sin(a) * 0.62 : s ? -0.1 : 0.12
      p.rotation.z = andando ? -(0.1 + 1.05 * Math.max(0, Math.sin(a + 1.9)) ** 1.5) : -0.06
    }
    paso(pA[0], pA[1], 0)
    paso(pB[0], pB[1], Math.PI)
    cadera.position.y = 0.875 + (andando ? Math.cos(2 * f) * 0.03 - 0.035 : 0)
    cadera.rotation.z = andando ? -0.13 : -0.05 + Math.sin(t * 2.6) * 0.012
    cadera.rotation.y = andando ? Math.sin(f) * 0.16 : 0
    cabeza.rotation.z = andando ? 0.09 + Math.cos(2 * f) * 0.025 : -0.06
    bF[0].rotation.z = 0.62 + (andando ? -Math.sin(f) * 0.13 : 0.3)
    bF[1].rotation.z = 0.92
    bL[0].rotation.z = andando ? 0.1 - Math.sin(f) * 0.75 : 1.4
    bL[1].rotation.z = andando ? 0.55 + 0.25 * Math.sin(f) : 0.25 + Math.sin(t * 13) * 0.14
    lampara.rotation.z = -(bF[0].rotation.z + bF[1].rotation.z + cadera.rotation.z) + (andando ? Math.sin(f + 0.6) * 0.2 : 0)
    uPies.value.set(x, 0, Z_CAMINO)
    const dentro = THREE.MathUtils.clamp((15.2 - Math.abs(x)) / 1.6, 0, 1)
    escena.updateMatrixWorld(true)
    lampara.getWorldPosition(w)
    farol.position.copy(w)
    farol.position.z += 0.32
    farol.position.x += 0.1
    const temblor = 0.94 + 0.06 * Math.sin(t * Math.PI * 6.4) * Math.sin(t * Math.PI * 2.2)
    farol.intensity = 30 * dentro * temblor
    const enFallo = !cierre && t >= FALLO && t < ARREGLADO
    const latido = enFallo ? 0.55 + 0.45 * Math.sin(t * Math.PI * 4) : 0
    alarma.intensity = 3.6 * latido
    if (cierre) {
      fig.visible = false
      farol.intensity = 0
    }
    for (const l of leds) {
      const { i, f: fila } = l.userData
      const rot = i === AVERIADO && enFallo
      const on = azar(i * 77 + fila * 9 + Math.floor(t * 4) * 13) > 0.3
      l.material.color.setRGB(
        ...(rot ? [2.6 * latido + 0.4, 0.14 * latido, 0.08 * latido] : on ? [0.16, 1.25, 0.55] : [0.03, 0.2, 0.1]),
      )
    }
    const c = componer.material.uniforms
    for (const d of datos) {
      const u = (t * (0.2 + 0.1 * (d.n % 2)) + d.n * 0.31) % 1
      d.c.getPointAt(u, d.punto.position)
      d.punto.visible = !(d.corta && enFallo)
      d.punto.material.color.setRGB(0.5, 2.4, 1.2)
    }
    chispas.forEach((k, i) => {
      const cuadro = t * 1.9 + i / 16,
        vida = cuadro % 1,
        tanda = Math.floor(cuadro)
      const an = azar(i * 3 + tanda * 17) * 6.283,
        vel = 0.25 + 0.5 * azar(i + tanda * 7)
      k.visible = !cierre && !andando && t > LLEGA + 0.25 && t < ARREGLADO - 0.15
      k.position.set(
        roto.x - 0.4 + Math.cos(an) * vel * vida,
        1.32 + Math.sin(an) * vel * vida * 0.7 - vida * vida * 0.75,
        roto.z + 0.56 + azar(i) * 0.3,
      )
      k.scale.setScalar(1.4 * (1 - vida))
    })
    if (cierre || t < FALLO || t > ARREGLADO + 1.7) rotular('', '#fff')
    else if (t < LLEGA) rotular('caído', '#ff5a4c')
    else if (t < ARREGLADO) rotular('en ello', '#ffb054')
    else rotular('resuelto', '#6fe39a')
    {
      const p0 = new THREE.Vector3(roto.x, altoRoto + 0.86, roto.z).project(cam)
      const wz = 0.105,
        hz = wz * (96 / 512) * (W / H)
      c.marco.value.set(p0.x * 0.5 + 0.5 - wz / 2, p0.y * 0.5 + 0.5 - hz / 2, wz, hz)
    }
    w.project(cam)
    c.luz.value.set(w.x * 0.5 + 0.5, w.y * 0.5 + 0.5, cierre ? 0 : dentro * temblor)
    w.set(roto.x, 1.1, roto.z + 0.5).project(cam)
    c.rojo.value.set(w.x * 0.5 + 0.5, w.y * 0.5 + 0.5, latido)
  }

  const pasar = (rt, capas, { limpiar = true, material = null, conAgua = false } = {}) => {
    agua.visible = conAgua
    cam.layers.disableAll()
    capas.forEach((k) => cam.layers.enable(k))
    escena.overrideMaterial = material
    r.autoClear = limpiar
    r.setRenderTarget(rt)
    r.setClearColor(0, 0)
    r.render(escena, cam)
    escena.overrideMaterial = null
  }
  return function dibujar(t) {
    t = ((t % DURACION) + DURACION) % DURACION
    uTiempo.value = t
    agua.material.uniforms.t.value = t
    componer.material.uniforms.t.value = t
    animar(t)
    r.shadowMap.needsUpdate = true
    pasar(rtFig, [OBJ, FIG]) // solo para calcular las sombras con todo delante
    pasar(rtObj, [OBJ], { conAgua: true })
    pasar(rtDet, [OBJ], { material: tapar })
    pasar(rtDet, [HIERBA_DETRAS], { limpiar: false })
    const plena = farol.intensity
    farol.intensity = plena * 0.2
    luna.intensity = 3.6
    relleno.intensity = 0.9 // el farol va en su mano: de cerca lo quemaría
    pasar(rtFig, [FIG])
    farol.intensity = plena
    luna.intensity = 2.7
    relleno.intensity = 0.42
    pasar(rtDel, [HIERBA_DELANTE])
    r.autoClear = true
    r.setRenderTarget(rtFin)
    componer.render(r)
    r.setRenderTarget(null)
    comp.render()
  }
}
