import { motos, vitesse } from './config.js'
import {
  AdditiveBlending, Box3, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color,
  DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, ShaderMaterial, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const colors = ['#348cff', '#ff323e', '#ffc52e']
const lanes = [-0.84, 0, 0.84]
const doorStart = motos.ouvertureGarage
const bikeStart = motos.premiereMoto
const launchGap = motos.entreMotos
const trailDuration = 0.46
const samples = 30

function route(x, edge, bounds, lane) {
  const { min, max } = bounds
  const padding = 1.93 + lane * 1.36
  const [left, right, back, front] = [min.x - padding, max.x + padding, min.z - padding, max.z + padding]
  const ground = min.y - 0.18
  const join = 4.35
  const curve = (points, closed = false) => {
    const path = new CatmullRomCurve3(points.map(([px, pz, y = ground]) => new Vector3(px, y, pz)), closed)
    path.arcLengthDivisions = 160
    return path
  }
  const entrance = curve([
    [x, edge - 1.34, 0.02], [x, edge + 0.65, 0.02], [x + 0.04, 2.70, -0.08],
    [right - 1.35, join - 0.86, -0.16], [right - 0.24, join - 0.51, ground + 0.12],
    [right, join],
  ])
  const loop = curve([
    [right, join], [right, front - 0.9], [right - 0.58, front - 0.02],
    [right - 1.65, front], [left + 1.12, front], [left + 0.24, front - 0.26],
    [left, front - 1.23], [left, back + 1.18], [left + 0.27, back + 0.24],
    [left + 1.12, back], [right - 1.09, back], [right - 0.25, back + 0.27],
    [right, back + 1.12],
  ], true)
  const exit = curve([[right, join], [right, join + 1.10], [right + 0.24, join + 4.4],
    [right + 1.25, join + 16, ground + 1.2], [right + 2, join + 32, ground + 3.0]])
  return [entrance, loop, loop, exit]
}

function makeTrackMarkers(curve) {
  const positions = []
  for (let i = 0; i < 32; i++) {
    const a = curve.getPointAt(i / 32)
    const b = curve.getPointAt((i + 0.24) / 32)
    const direction = b.clone().sub(a).normalize()
    const offset = new Vector3(direction.z, 0, -direction.x).multiplyScalar(0.038)
    a.y += 0.014
    b.y += 0.014
    const corners = [a.clone().sub(offset), a.clone().add(offset), b.clone().add(offset), b.clone().sub(offset)]
    for (const index of [0, 1, 2, 0, 2, 3]) positions.push(...corners[index].toArray())
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    color: new Color('#4895ad'), side: DoubleSide, transparent: true, opacity: 0, depthWrite: false,
  }))
  mesh.userData.ignoreHover = true
  return mesh
}

function makeTrail(tint) {
  const positions = new Float32Array(samples * 6)
  const uv = []
  const indices = []
  for (let i = 0; i < samples; i++) {
    uv.push(i / (samples - 1), 0, i / (samples - 1), 1)
    const a = i * 2
    if (i < samples - 1) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  geometry.setIndex(indices)
  const material = new ShaderMaterial({
    uniforms: { tint: { value: tint } },
    side: DoubleSide, blending: AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 trailUV;
      void main() {
        trailUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 tint;
      varying vec2 trailUV;
      void main() {
        float fade = 1.0 - trailUV.x;
        float core = pow(1.0 - abs(trailUV.y * 2.0 - 1.0), 2.0);
        gl_FragColor = vec4(tint * 3.2, fade * fade * (0.13 + 0.76 * core));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.userData.ignoreHover = true
  return mesh
}

function mergeBike(template) {
  const parts = new Map()
  template.updateMatrixWorld(true)
  template.traverse((part) => {
    if (!part.isMesh) return
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
    // Les pièces de la moto ont des matériaux unis. Position et normale suffisent.
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    }
    geometry.applyMatrix4(part.matrixWorld)
    if (!parts.has(part.material)) parts.set(part.material, [])
    parts.get(part.material).push(geometry)
  })
  const bike = new Group()
  for (const [material, geometries] of parts) {
    const mesh = new Mesh(mergeGeometries(geometries), material)
    bike.add(mesh)
    for (const geometry of geometries) geometry.dispose()
  }
  return bike
}

function makeRacer(template, parent, curves, color, index) {
  const tint = new Color(color)
  const bike = new Group()
  bike.name = ['Moto bleue', 'Moto rouge', 'Moto jaune'][index]
  const body = template.clone(true)
  for (const part of body.children) {
    if (part.material.userData.teinte_moto) {
      part.material = part.material.clone()
      part.material.emissive.copy(tint)
      part.material.color.copy(tint).multiplyScalar(0.18)
    }
    part.userData.ignoreHover = true
  }
  const trail = makeTrail(tint)
  bike.add(body)
  parent.add(bike, trail)
  const durations = [1.95, 4.55 + index * 0.13, [4.70, 3.88, 3.17][index], 1.68]
  const length = durations.reduce((sum, duration) => sum + duration, 0)
  const start = bikeStart + index * launchGap
  const position = new Vector3()
  const direction = new Vector3()
  const ahead = new Vector3()

  function sample(time, target) {
    let leg = 0
    while (leg < durations.length - 1 && time > durations[leg]) {
      time -= durations[leg]
      leg++
    }
    let progress = MathUtils.clamp(time / durations[leg], 0, 1)
    if (leg === 0) progress *= 0.42 + 0.58 * progress
    if (leg === 2) progress += [0.0, 0.12, 0.25][index] * Math.sin(Math.PI * progress)
    if (leg === 3) progress *= 0.36 + 0.64 * progress
    return curves[leg].getPointAt(progress, target)
  }

  function update(time) {
    const local = time - start
    bike.visible = time >= 0 && local < length
    trail.visible = bike.visible && local > 0.52
    if (!bike.visible) return
    sample(local, bike.position)
    sample(local + 0.04, ahead)
    sample(local - 0.04, position)
    direction.subVectors(ahead, position)
    const yaw = Math.atan2(direction.x, direction.z)
    bike.rotation.y = yaw
    sample(local + 0.16, position).sub(ahead)
    const turn = Math.atan2(Math.sin(Math.atan2(position.x, position.z) - yaw),
      Math.cos(Math.atan2(position.x, position.z) - yaw))
    body.rotation.z = MathUtils.clamp(-turn * 1.4, -0.48, 0.48)
    if (!trail.visible) return
    const vertices = trail.geometry.attributes.position
    for (let i = 0; i < samples; i++) {
      sample(local - trailDuration * i / (samples - 1) - 0.085, position)
      vertices.setXYZ(i * 2, position.x, position.y + 0.13, position.z)
      vertices.setXYZ(i * 2 + 1, position.x, position.y + 0.53, position.z)
    }
    vertices.needsUpdate = true
  }
  return { update, end: start + length }
}

export function createBikeRace(model, garage) {
  let template
  let street
  model.traverse((object) => {
    if (object.userData.id_web === 'Socle_Rue_et_Trottoirs') street = object
    if (object.userData.moto_course) template = object
  })
  if (!template || !garage || !street) return
  template.removeFromParent()

  const origin = model.getWorldPosition(new Vector3())
  const bounds = new Box3().setFromObject(street).translate(origin.clone().negate())
  const center = garage.center

  const group = new Group()
  group.name = 'Garage · Course des motos'
  model.add(group)
  const bike = mergeBike(template)
  const lanesOutside = route(center.x, center.z, bounds, 1.45)
  const markers = makeTrackMarkers(lanesOutside[1])
  group.add(markers)
  const racers = lanes.map((lane, i) => makeRacer(bike, group,
    route(center.x + lane, center.z, bounds, lane), colors[i], i))

  const closeAt = bikeStart + (racers.length - 1) * launchGap + motos.fermetureApresDerniere
  const finish = Math.max(...racers.map((racer) => racer.end))
  const end = finish + motos.pauseFinale
  let time = -1

  function pose() {
    const opening = MathUtils.smoothstep(time, doorStart, doorStart + motos.dureeOuverture)
    const closing = MathUtils.smoothstep(time, closeAt, closeAt + motos.dureeFermeture)
    garage.open(opening * (1 - closing))
    for (const racer of racers) racer.update(time)
    markers.visible = time >= 0
    markers.material.opacity = 0.55 * MathUtils.smoothstep(time, 3.2, 4.6)
      * (1 - MathUtils.smoothstep(time, finish - 0.7, end - 0.4))
  }
  pose()

  return {
    start() {
      time = 0
      pose()
    },
    reset() {
      time = -1
      pose()
    },
    update(seconds) {
      if (time < 0) return
      time = Math.min(time + seconds * vitesse.motos, end)
      pose()
      if (time === end) this.reset()
    },
    get playing() { return time >= 0 },
  }
}
