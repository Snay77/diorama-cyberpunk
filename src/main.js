import { fourgon, glitchs, lumieres } from './config.js'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createFlight } from './flight.js'
import { createStudio } from './studio.js'
import { createNight } from './night.js'
import { createLightningRod } from './lightningRod.js'
import { createBulb } from './bulb.js'
import { createMusic } from './music.js'
import { createGlitch } from './glitch.js'
import { createRoofLighting } from './roof.js'
import { createBikeRace } from './garage.js'
import { createBarDoor, createGarageDoor } from './doors.js'
import { createPolicePatrol } from './police.js'
import { createRobotDuel } from './duel.js'

const app = document.querySelector('#app')
const button = document.querySelector('#lights')
const status = document.querySelector('#status')
const progress = document.querySelector('progress')
const percent = document.querySelector('#percent')
function showProgress(value, label, detail = value + ' %') {
  progress.value = value
  percent.textContent = detail
  if (status.textContent !== label) status.textContent = label
}

const formatMo = bytes => (bytes / 1e6).toFixed(1).replace('.', ',')
function showDownload({ loaded }) {
  // Les 15 derniers pourcents sont réservés à la préparation de la scène.
  const total = __DIORAMA_BYTES__
  const received = Math.min(loaded, total)
  showProgress(85 * received / total, 'Téléchargement…', `${formatMo(received)} / ${formatMo(total)} Mo`)
}
showDownload({ loaded: 0 })
let music
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const glitchButton = document.querySelector('#glitch')
const glitch = createGlitch(glitchButton, reduceMotion, effect => music?.playGlitch(effect))

const scene = new THREE.Scene()
scene.background = new THREE.Color('#10131c')

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 160)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.AgXToneMapping
renderer.toneMappingExposure = 0.94
app.prepend(renderer.domElement)

const composer = new EffectComposer(renderer)
const studio = createStudio(scene, camera)
composer.addPass(new RenderPass(scene, camera))
composer.addPass(studio.contactShadows)
composer.addPass(studio.beams)
composer.addPass(new UnrealBloomPass(new THREE.Vector2(), 0.055, 0.25, 1.65))
composer.addPass(glitch.pass)
composer.addPass(new OutputPass())

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.enablePan = false
controls.minZoom = 0.8
controls.maxZoom = 3
controls.zoomSpeed = 0.7
controls.minPolarAngle = THREE.MathUtils.degToRad(35)
controls.maxPolarAngle = THREE.MathUtils.degToRad(80)

const room = new RoomEnvironment()
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(room, 0.06).texture
scene.environmentIntensity = 0.16
room.dispose()
pmrem.dispose()

// Ordre et durée de l'allumage. Les noms viennent des propriétés exportées depuis Blender.
const order = [
  'enseigne', 'entree', 'fenetre', 'toit', 'balise', 'garage',
  'trottoir', 'sous_chassis', 'roues', 'phares', 'feux_arriere',
]
const delay = lumieres.entreGroupes * 1000
const fade = lumieres.fondu * 1000
const duration = delay * (order.length - 1) + fade
const channels = []
const clubColors = ['#7d43ff', '#ed378f', '#2b9bff', '#2bd8ba'].map((color) => new THREE.Color(color))
const clubColorDuration = lumieres.parCouleur * 1000
const clubLights = []
const clubStart = order.indexOf('fenetre') * delay

let time = 0
let lightsOn = false
let previousFrame
let bounds
let flight
let barDoor
let policePatrol
const garageScenes = []
let nextScene = 0
let activeModel
let night
let rod
let studioSurfaces = []
let sceneReady = false
let vehicle
let hoverGroups = []
let hoverVehicle = false
let vehicleReady = false
let bodyHighlight = 0
let roofLighting
const bodyPaint = []
// Compensation des surfaces diffuses pour l'éclairage temps réel du studio.
const studioTints = {
  PBR_Beton_architectural: new THREE.Color(0.94, 0.92, 0.88),
  PBR_Dalles_humides: new THREE.Color(0.70, 0.61, 0.62),
  PBR_Asphalte_et_marquages: new THREE.Color(0.67, 0.58, 0.61),
}

function addWindowBeam(model) {
  const spot = model.getObjectByName('LUM_Club_Vers_vitre')
  const window = model.getObjectByName('Club_Vitre')
  if (!spot?.isSpotLight || !window) return

  window.updateWorldMatrix(true, false)
  const opening = new THREE.Box3().setFromObject(window)
  const size = opening.getSize(new THREE.Vector3())
  const light = new THREE.Group()
  light.position.copy(model.worldToLocal(opening.getCenter(new THREE.Vector3())))
  model.add(light)

  const width = 32
  const length = 64
  const mask = new Uint8Array(width * length * 4)
  for (let y = 0; y < length; y++) {
    const along = y / (length - 1)
    const fade = (1 - along) ** 1.55
    for (let x = 0; x < width; x++) {
      const across = 1 - Math.abs(2 * x / (width - 1) - 1)
      mask[4 * (y * width + x) + 1] = Math.round(255 * fade * across ** 1.9)
    }
  }
  const alphaMap = new THREE.DataTexture(mask, width, length)
  alphaMap.minFilter = alphaMap.magFilter = THREE.LinearFilter
  alphaMap.needsUpdate = true

  const material = new THREE.MeshBasicMaterial({
    alphaMap, transparent: true, opacity: 0, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, forceSinglePass: true,
  })
  material.color = spot.color

  // Les pans partent de différents endroits de la vitre pour éclairer toute l'ouverture.
  const w = size.z * 0.46
  const h = size.y * 0.46
  function sheet(a, b, c, d) {
    const shape = new THREE.BufferGeometry()
    shape.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3))
    shape.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    shape.setIndex([0, 1, 2, 0, 2, 3])
    const beam = new THREE.Mesh(shape, material)
    beam.renderOrder = 3
    beam.userData.ignoreHover = true
    light.add(beam)
  }
  for (const offset of [-0.86, -0.43, 0, 0.43, 0.86]) {
    const y = h * offset
    sheet([0, y, -w], [0, y, w], [1.8, 1.24 * y - 0.72, 0.8], [1.8, 1.24 * y - 0.72, -0.8])
  }
  for (const offset of [-0.72, 0, 0.72]) {
    const z = w * offset
    sheet([0, -h, z], [0, h, z], [1.8, 0.05, 1.55 * z], [1.8, -1.41, 1.55 * z])
  }
  const glow = material.clone()
  glow.alphaMap = null
  glow.color = spot.color
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, 2 * h), glow)
  pane.rotation.y = Math.PI / 2
  pane.position.x = 0.008
  pane.renderOrder = 2
  pane.userData.ignoreHover = true
  light.add(pane)
  channels.push(
    { target: material, property: 'opacity', level: 0.33, start: clubStart, group: 'fenetre', preview: 0 },
    { target: glow, property: 'opacity', level: 0.31, start: clubStart, group: 'fenetre', preview: 0 },
  )
}

function registerLights(model) {
  function add(target, property, level) {
    const group = target.userData.groupe_allumage
    const index = order.indexOf(group)
    if (index === -1) return
    channels.push({ target, property, level, start: index * delay, group, preview: 0 })
    if (group === 'fenetre') clubLights.push(target.isLight ? target.color : target.emissive)
    target[property] = 0
  }

  const materials = new Set()
  roofLighting = createRoofLighting(model)
  add(roofLighting.power, 'value', 1)
  model.traverse((object) => {
    if (object.isMesh) {
      const list = Array.isArray(object.material) ? object.material : [object.material]
      object.castShadow = list.every((material) => !material.transparent)
      object.receiveShadow = true
      for (const material of list) materials.add(material)
    }

    if (object.isLight) {
      const group = object.userData.groupe_allumage
      if (group === 'entree' || group === 'fenetre') {
        // Les murs et le cadre occultent les projecteurs. Leurs ombres restent fixes.
        object.castShadow = true
        object.distance = group === 'entree' ? 3 : 5
        object.shadow.camera.near = 0.06
        object.shadow.normalBias = 0.012
        object.shadow.autoUpdate = false
        object.shadow.needsUpdate = true
      }

      const spillLevels = { entree: 0.009, garage: 0.005, toit: 0.008, phares: 0.0065, trottoir: 0.0065, sous_chassis: 0.0065 }
      const scale = spillLevels[group] ?? 0.019
      add(object, 'intensity', object.intensity * scale)
    }
  })

  for (const material of materials) {
    const id = material.userData.id_web ?? material.name
    if (studioTints[id]) material.color.multiply(studioTints[id])
    if (material.emissive) add(material, 'emissiveIntensity', material.emissiveIntensity * 0.78)
    if (id.startsWith('PBR_Peinture_fourgon')) {
      bodyPaint.push({ material, color: material.color.clone() })
    }
    if (id === 'PBR_Asphalte_et_marquages') {
      // Garder le grain de la chaussée lisible à l'angle rasant.
      for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
        if (texture) texture.anisotropy = 8
      }
      material.normalScale.multiplyScalar(1.12)
    }
  }
  addWindowBeam(model)
  model.traverse((object) => {
    if ((object.isMesh || object.isSprite) && [object.material].flat().some((material) => material.transparent)) {
      studio.contactShadows.transparentMeshes.push(object)
    }
  })
}

function updateLights(seconds = 0, now = 0) {
  const highlight = THREE.MathUtils.damp(bodyHighlight, hoverVehicle ? 1 : 0, 12, seconds)
  if (highlight !== bodyHighlight) {
    bodyHighlight = highlight
    for (const { material, color } of bodyPaint) material.color.copy(color).multiplyScalar(1 + highlight * 0.48)
  }

  if (roofLighting) {
    roofLighting.phase.value = (now / (clubColorDuration * clubColors.length)) % 1
    roofLighting.motion.value = reduceMotion.matches ? 0 : 1
  }
  for (const channel of channels) {
    const { target, property, level, start, group } = channel
    const preview = !lightsOn && hoverGroups.includes(group) ? 0.72 : 0
    channel.preview = THREE.MathUtils.damp(channel.preview, preview, 12, seconds)
    if (channel.preview < 0.002) channel.preview = 0
    const lit = THREE.MathUtils.smoothstep(time, start, start + fade)
    const boost = lightsOn && vehicleLights.includes(group)
      ? highlight * (property === 'emissiveIntensity' ? 0.45 : 0.16)
      : 0
    const available = policePatrol?.lightLevel(group, start) ?? 1
    target[property] = level * Math.max(lit, channel.preview) * (1 + boost) * available
  }
}

function updateClub(now) {
  clubLights.forEach((color, index) => {
    const phase = now / clubColorDuration + index * 0.65
    const step = Math.floor(phase)
    const mix = THREE.MathUtils.smoothstep(phase - step, 0, 1)
    color.lerpColors(clubColors[step % clubColors.length], clubColors[(step + 1) % clubColors.length], mix)
  })
}

function toggleLights() {
  if (button.disabled) return
  if (rod.pending) {
    rod.reset()
    button.textContent = 'Allumer le diorama'
    return
  }
  if (!lightsOn && !reduceMotion.matches) {
    rod.start()
    button.textContent = 'Annuler l’allumage'
    return
  }
  setPower(!lightsOn)
}

function setPower(on) {
  lightsOn = on
  if (!on) rod.reset()
  music.setLights(lightsOn)
  flight?.setPower(lightsOn)
  if (lightsOn) {
    glitch.trigger('boot', glitchs.apresAllumage)
    barDoor?.prepareOpening()
    night.start()
  }
  refreshHover()
  button.textContent = lightsOn ? 'Éteindre le diorama' : 'Allumer le diorama'
  button.setAttribute('aria-pressed', String(lightsOn))

  if (reduceMotion.matches) {
    time = lightsOn ? duration : 0
    barDoor?.update(0, lightsOn, false, true)
    updateLights()
  }
}

button.addEventListener('click', toggleLights)

// Un glisser pour tourner la caméra ne compte pas comme un clic.
const canvas = renderer.domElement
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const bulb = createBulb(scene, studio, camera, canvas)
let lampPoint
let clickable = false
const vehicleLights = ['phares', 'feux_arriere', 'roues', 'sous_chassis']
let hoverPoint
let press

function aimAt(x, y) {
  const rect = canvas.getBoundingClientRect()
  pointer.set(
    ((x - rect.left) / rect.width) * 2 - 1,
    1 - ((y - rect.top) / rect.height) * 2,
  )
  raycaster.setFromCamera(pointer, camera)
}

function pickDiorama() {
  return activeModel && raycaster.intersectObject(activeModel, true).find(({ object }) => {
    if (object.userData.ignoreHover) return false
    for (let node = object; node; node = node.parent) if (!node.visible) return false
    return true
  })
}

function sampleLamp(x, y, position) {
  aimAt(x, y)
  const hit = pickDiorama()
  const surface = hit ?? raycaster.intersectObjects(studioSurfaces, false)[0]
  if (!surface) {
    raycaster.ray.at(10, position)
    return 0
  }
  position.copy(surface.point).addScaledVector(raycaster.ray.direction, -0.65)
  if (policePatrol?.lockdown) return 0
  return hit ? (lightsOn ? 1.65 : 3.2) : 6
}

function refreshHover() {
  hoverGroups = []
  hoverVehicle = false
  let hoverDoor = false
  if (activeModel && hoverPoint && !press && (!lightsOn || flight?.ready)) {
    aimAt(hoverPoint.x, hoverPoint.y)
    const hit = pickDiorama()
    if (hit) {
      hoverDoor = lightsOn && barDoor?.contains(hit.object)
      let object = hit.object
      while (object && object !== vehicle) object = object.parent
      if (object === vehicle) {
        if (lightsOn) hoverVehicle = true
        else hoverGroups = vehicleLights
      } else if (!lightsOn) {
        const { material } = hit.object
        const surface = Array.isArray(material) ? material[hit.face?.materialIndex] : material
        const group = interactionGroup(hit.object) ?? surface?.userData.groupe_allumage
        if (group) hoverGroups = [group]
      }
    }
  }
  clickable = Boolean(hoverVehicle || hoverDoor || hoverGroups.length)
  canvas.style.cursor = sceneReady && lampPoint ? 'none' : ''
}

function interactionGroup(object) {
  for (let node = object; node; node = node.parent) {
    const id = node.userData.id_web ?? node.name
    if (node.userData.groupe_allumage) return node.userData.groupe_allumage
    if (id.startsWith('Club_')) return 'fenetre'
    if (id.includes('Garage')) return 'garage'
    if (id === 'Cube') return 'entree'
  }
}

canvas.addEventListener('pointerdown', (event) => {
  press = event.isPrimary && event.button === 0
    ? { id: event.pointerId, x: event.clientX, y: event.clientY }
    : undefined
  hoverPoint = undefined
  refreshHover()
})
canvas.addEventListener('pointermove', (event) => {
  if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press = undefined
  if (event.pointerType === 'touch') return
  lampPoint = { x: event.clientX, y: event.clientY }
  hoverPoint = event.buttons ? undefined : lampPoint
  refreshHover()
})
canvas.addEventListener('pointercancel', () => { press = undefined; clearHover() })
function clearHover() {
  lampPoint = undefined
  hoverPoint = undefined
  refreshHover()
}
canvas.addEventListener('pointerleave', clearHover)
window.addEventListener('blur', clearHover)
canvas.addEventListener('pointerup', (event) => {
  const clicked = press?.id === event.pointerId
  press = undefined
  if (!clicked) return

  aimAt(event.clientX, event.clientY)
  if (lightsOn && barDoor?.contains(pickDiorama()?.object)) barDoor.toggle()
  else if (!flight?.click(raycaster)) toggleLights()
  if (event.pointerType !== 'touch') {
    lampPoint = hoverPoint = { x: event.clientX, y: event.clientY }
    refreshHover()
  }
})
controls.addEventListener('change', refreshHover)

function fitCamera() {
  if (!bounds) return

  const aspect = app.clientWidth / app.clientHeight
  const halfHeight = Math.max(bounds.y, bounds.x / aspect) * 1.12
  camera.left = -halfHeight * aspect
  camera.right = halfHeight * aspect
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.updateProjectionMatrix()
}

new GLTFLoader().loadAsync(
  import.meta.env.BASE_URL + 'diorama.glb',
  showDownload,
).then(async ({ scene: model }) => {
    showProgress(87, 'Préparation de la scène…')
    const box = new THREE.Box3().setFromObject(model)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    model.position.set(-center.x, -box.min.y, -center.z)
    const garage = createGarageDoor(model)
    const bikeRace = createBikeRace(model, garage)
    barDoor = createBarDoor(model)
    policePatrol = createPolicePatrol(model, garage, reduceMotion)
    vehicle = model.getObjectByName('Fourgon')
    const robotDuel = createRobotDuel(model, reduceMotion, () => glitch.trigger('impact'))
    if (policePatrol) garageScenes.push(policePatrol)
    if (bikeRace) garageScenes.push(bikeRace)
    if (robotDuel) garageScenes.push(robotDuel)
    registerLights(model)
    activeModel = model
    if (vehicle) flight = createFlight(vehicle, (reduceMotion.matches ? 0 : duration / 1000) + fourgon.premierDepart, () => {
      if (!garageScenes.length) return
      const animation = garageScenes[nextScene]
      nextScene = (nextScene + 1) % garageScenes.length
      animation.start()
      return animation
    })
    scene.add(model)
    studioSurfaces = studio.addBase(size)
    rod = createLightningRod(model, studio)
    night = createNight(scene, studio, model, () => {
      music?.playThunder()
      glitch.trigger('lightning', glitchs.apresEclair)
    }, (duration, strength) => music?.playNeon(duration, strength))

    controls.target.y = size.y * 0.48
    const distance = 2.5 * Math.max(size.x, size.z)
    camera.position.set(distance * 0.945, controls.target.y + distance * 0.62, distance)
    controls.minAzimuthAngle = 0
    controls.maxAzimuthAngle = Math.PI / 2
    controls.update()

    // La diagonale du socle donne assez de recul pour cadrer aussi sur mobile.
    const halfWidth = Math.hypot(size.x + 0.44, size.z + 0.44) / 2
    bounds = { x: halfWidth, y: size.y * 0.5 + halfWidth * 0.47 }
    fitCamera()
    showProgress(90, 'Préparation des animations…')
    try {
      await policePatrol?.preload(renderer, scene, camera)
      showProgress(96, 'Préparation des animations…')
      await robotDuel?.preload(renderer, scene, camera)
    } catch (error) {
      console.warn('Préparation du rendu des animations indisponible.', error)
    }
    showProgress(100, 'Diorama prêt')
    music = createMusic(document.querySelector('#music'))
    function enter() {
      document.querySelector('#intro').hidden = true
      app.inert = false
      sceneReady = true
      refreshHover()
    }
    glitchButton.hidden = false
    button.disabled = false
    if (await music.autoplay()) return enter()
    document.querySelector('#loading').hidden = true
    document.querySelector('#choice').hidden = false
    const withSound = document.querySelector('#with-sound')
    withSound.onclick = () => {
      music.enable()
      enter()
    }
    document.querySelector('#silent').onclick = enter
    withSound.focus()
}).catch(error => {
  status.textContent = 'Impossible de charger le diorama.'
  progress.hidden = true
  percent.hidden = true
  const retry = document.querySelector('#retry')
  retry.hidden = false
  retry.onclick = () => location.reload()
  console.error(error)
})

function resize() {
  const width = app.clientWidth
  const height = app.clientHeight
  if (!width || !height) return
  renderer.setSize(width, height, false)
  composer.setSize(width, height)
  fitCamera()
}

window.addEventListener('resize', resize)
resize()

renderer.setAnimationLoop((now) => {
  const elapsed = now - (previousFrame ?? now)
  previousFrame = now
  if (activeModel && !sceneReady) return
  const seconds = Math.min(elapsed / 1000, 0.12)
  if (rod?.update(seconds, camera)) {
    music.playThunder(true)
    setPower(true)
  }
  time = THREE.MathUtils.clamp(time + (lightsOn ? elapsed : -elapsed), 0, duration)
  const wasLocked = policePatrol?.lockdown
  for (const animation of garageScenes) animation.update(seconds)
  if (!wasLocked && policePatrol?.lockdown) glitch.trigger('police')
  barDoor?.update(seconds, lightsOn, policePatrol?.lockdown, reduceMotion.matches)
  updateLights(elapsed / 1000, now)
  if ((time > clubStart || hoverGroups.includes('fenetre')) && !reduceMotion.matches) updateClub(now)
  flight?.update(elapsed / 1000, now)
  if (Boolean(flight?.ready) !== vehicleReady) {
    vehicleReady = Boolean(flight?.ready)
    refreshHover()
  }
  controls.update()
  night?.update(camera, controls.target, time / duration, lightsOn, seconds, reduceMotion.matches, policePatrol?.beamLevel, rod.active)
  if (sceneReady) bulb.update(lampPoint, seconds, clickable, sampleLamp)
  if (sceneReady) glitch.update(seconds, !lightsOn && time === 0, lightsOn)
  composer.render()
})
