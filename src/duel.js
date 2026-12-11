import { vitesse } from './config.js'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Euler, Group,
  LineBasicMaterial, LineSegments, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  Quaternion, RingGeometry, Vector3,
} from 'three'
import { preloadScene } from './preload.js'

const ground = -0.13
const duration = 19.25
const ease = MathUtils.smoothstep
const lerp = MathUtils.lerp
const sides = ['left', 'right']

function track(time, keys) {
  const index = keys.findIndex(([at]) => time < at)
  if (index === -1) return keys.at(-1)[1]
  if (index === 0) return keys[0][1]
  const [a, from] = keys[index - 1]
  const [b, to] = keys[index]
  return lerp(from, to, ease(time, a, b))
}

function accent(time, start, peak, end) {
  return ease(time, start, peak) * (1 - ease(time, peak, end))
}

function rigParts(root) {
  const parts = {}
  root.traverse((part) => {
    if (part.userData.duel_piece) parts[part.userData.duel_piece] = part
    part.userData.ignoreHover = true
  })
  return parts
}

function addAnkles(rig) {
  for (const side of sides) {
    const shin = rig['shin_' + side]
    const ankle = new Group()
    ankle.position.y = -0.672
    const shoes = shin.children.filter((piece) => piece.position.y < -0.60)
    shin.add(ankle)
    for (const shoe of shoes) ankle.attach(shoe)
    rig['ankle_' + side] = ankle
  }
}

function makeMoves(moduleParts, targets) {
  return Object.entries(targets).map(([name, config]) => {
    const [bone, position, angles, scale, start = 0, end = 1, arc = [0, 0, 0]] = config
    const part = moduleParts[name]
    return {
      part, bone, start, end, scale,
      from: part.position.clone(),
      original: part.quaternion.clone(),
      offset: new Vector3(...position),
      turned: new Quaternion().setFromEuler(new Euler(...angles)),
      arc: new Vector3(...arc),
    }
  })
}

const relative = new Matrix4()
const local = new Matrix4()
const position = new Vector3()
const quaternion = new Quaternion()
const scale = new Vector3()

function fold(root, moves, amount) {
  root.updateWorldMatrix(true, false)
  relative.copy(root.matrixWorld).invert()
  for (const move of moves) {
    const { part, bone, from, original, offset, turned } = move
    bone.updateWorldMatrix(true, false)
    local.multiplyMatrices(relative, bone.matrixWorld)
    local.decompose(position, quaternion, scale)
    position.copy(offset).applyMatrix4(local)
    const t = ease(amount, move.start, move.end)
    part.position.lerpVectors(from, position, t).addScaledVector(move.arc, 4 * t * (1 - t))
    part.quaternion.slerpQuaternions(original, quaternion.multiply(turned), t)
    part.scale.setScalar(lerp(1, move.scale, t))
  }
}

function stance(rig, time, unfold, pose) {
  const {
    wind = 0, punch = 0, guard = 0, recoil = 0, walk = 0, duck = 0,
    inspect = 0, uppercut = 0, ready = 0, attackSide = -1,
  } = pose
  const spread = ease(unfold, 0.12, 0.75)
  const tucked = 1 - spread
  const stride = 0.47 * Math.sin(time * 9.6) * walk + 0.20 * ready + 0.12 * punch
  const bend = 0.12 + 0.63 * duck + 0.26 * wind + 0.13 * ready + 0.1 * guard + 0.72 * tucked
  const lean = 0.37 * duck + 0.16 * punch - 0.31 * recoil + 0.16 * wind
  const twist = attackSide * (0.53 * wind - 0.37 * punch) + 0.17 * guard
  // Les deux pieds restent au niveau de la chaussée quand les genoux fléchissent.
  rig.hips.position.y = 0.15 + 1.31 * Math.cos(bend) * Math.cos(stride)
  rig.hips.rotation.set(lean, twist, -attackSide * (0.14 * recoil + 0.10 * uppercut))
  rig.head.rotation.set(0.39 * inspect - 0.33 * duck - 0.27 * recoil, -0.46 * inspect - twist * 0.75, 0.06 * inspect)
  rig.head.scale.setScalar(ease(unfold, 0.56, 0.92))
  rig.hips.parent.scale.setScalar(0.48 + 0.52 * spread)
  rig.hips.parent.position.y = 0.59 * tucked

  for (const side of sides) {
    const sign = side === 'left' ? -1 : 1
    const active = sign === attackSide
    const strike = active ? punch : 0
    const cock = active ? wind : 0
    const cover = active ? guard * 0.56 : Math.max(guard, 0.33 * punch)
    const upper = rig['upper_' + side]
    upper.rotation.set(-0.15 - 0.38 * ready - 1.02 * strike + 0.74 * cock - 0.57 * cover
      - 0.36 * inspect + sign * stride * 0.58 - 0.44 * uppercut * strike,
    -sign * (0.18 * cover + 0.32 * strike), sign * (0.16 + 0.33 * cock + 0.22 * recoil + 0.18 * inspect), 'YXZ')
    rig['fore_' + side].rotation.x = lerp(-0.25 - 0.61 * ready - 0.59 * cover - 0.42 * cock
      - 0.88 * inspect - 0.91 * tucked, -0.12 - 0.23 * uppercut, strike)
    const thigh = rig['thigh_' + side]
    thigh.rotation.set(-bend + sign * stride, 0, sign * (0.12 + 0.12 * ready))
    thigh.quaternion.premultiply(quaternion.copy(rig.hips.quaternion).invert())
    const lift = 0.40 * Math.max(0, sign * Math.cos(time * 9.6)) * walk
    rig['shin_' + side].rotation.x = 2 * bend + lift
    rig['ankle_' + side].rotation.x = -bend - sign * stride - lift
  }
}

function makeBurst(parent, from, color, groundRing = false) {
  const effect = new Group()
  effect.position.fromArray(from)
  effect.rotation.set(groundRing ? -Math.PI / 2 : 0.14, groundRing ? 0 : 0.5, 0)
  parent.add(effect)
  const material = new MeshBasicMaterial({
    color, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
  })
  const ring = new Mesh(new RingGeometry(0.72, 1, 24), material)
  ring.userData.ignoreHover = true
  effect.add(ring)

  const streaks = []
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.4
    const inner = 0.22 + (i % 5) * 0.12
    const outer = inner + 0.22 + (i % 3) * 0.23
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    streaks.push(x * inner, y * inner, 0, x * outer, y * outer, (i % 4) * 0.06)
  }
  const sparksGeometry = new BufferGeometry()
  sparksGeometry.setAttribute('position', new BufferAttribute(new Float32Array(streaks), 3))
  const sparks = new LineSegments(sparksGeometry, new LineBasicMaterial({
    color: material.color.clone().multiplyScalar(2.5), transparent: true,
    depthWrite: false, blending: AdditiveBlending,
  }))
  sparks.userData.ignoreHover = true
  effect.add(sparks)
  return (time) => {
    effect.visible = time >= 0 && time < 0.43
    if (!effect.visible) return
    const progress = time / 0.43
    ring.scale.setScalar(lerp(0.18, groundRing ? 1.40 : 0.86, progress))
    ring.material.opacity = 0.65 * (1 - progress) ** 2
    sparks.scale.setScalar(lerp(0.16, groundRing ? 1.68 : 1.35, progress))
    sparks.material.opacity = 0.93 * (1 - progress) ** 1.35
  }
}

export function createRobotDuel(model, reduceMotion, onImpact) {
  const hero = model.children.find((part) => part.userData.duel_hero)
  const rival = model.children.find((part) => part.userData.duel_rival)
  const jet = model.children.find((part) => part.userData.duel_jet)
  const van = model.children.find((part) => part.userData.duel_van)
  if (!van || !hero || !rival || !jet) return

  const group = new Group()
  group.name = 'Duel · Fourgon et chasseur'
  group.visible = false
  const heroRoot = new Group()
  const rivalRoot = new Group()
  heroRoot.name = 'Duel · Fourgon'
  rivalRoot.name = 'Duel · Chasseur'
  const heroRig = rigParts(hero)
  const rivalRig = rigParts(rival)
  addAnkles(heroRig)
  addAnkles(rivalRig)
  const shell = {}
  van.traverse((part) => {
    part.userData.ignoreHover = true
    if (part.userData.duel_panel) shell[part.userData.duel_panel] = part
  })
  heroRoot.add(hero, van)
  rivalRoot.add(rival, jet)
  group.add(heroRoot, rivalRoot)
  model.add(group)

  // Chaque panneau a sa propre fenêtre de mouvement et son dégagement latéral.
  const body = {
    cab: [heroRig.hips, [0, 0.92, 0.16], [0.26, 0, 0], 0.64, 0.28, 0.83, [0, 0.48, 0.12]],
    spine: [heroRig.hips, [0, 0.71, -0.34], [-1.52, 0, 0], 0.60, 0.08, 0.70, [0, 0.12, -0.32]],
  }
  for (const side of sides) {
    const sign = side === 'left' ? -1 : 1
    const shin = heroRig['shin_' + side]
    body['wheel_' + side] = [heroRig['upper_' + side], [sign * 0.29, -0.02, 0.03],
      [0, -sign * 0.26, 0], 0.85, 0.03, 0.75, [sign * 0.52, 0.23, -0.18]]
    body['calf_' + side] = [shin, [sign * 0.31, -0.32, -0.08],
      [0, 0, 0], 0.63, 0.16, 0.81, [sign * 0.26, 0.11, 0]]
    body['boot_' + side] = [shin, [0, -0.31, 0.045],
      [-1.54, 0, 0], 0.49, 0.13, 0.69, [sign * 0.04, 0.02, -0.07]]
    body['door_' + side] = [heroRig['fore_' + side], [sign * 0.17, -0.18, 0.035],
      [1.50, 0, 0], 0.38, 0.12, 0.94, [sign * 0.41, 0.24, 0.20]]
  }
  const heroMoves = makeMoves(shell, body)
  const jetMoves = makeMoves(rigParts(jet), {
    fuselage: [rivalRig.hips, [0, 0.81, 0.32], [1.40, 0, 0], 0.67],
    wing_left: [rivalRig.hips, [-0.51, 0.89, -0.19], [0.72, 0.48, -0.99], 0.66],
    wing_right: [rivalRig.hips, [0.51, 0.89, -0.19], [0.72, -0.48, 0.99], 0.66],
    engine_left: [rivalRig.shin_left, [-0.14, -0.22, -0.22], [-1.32, 0, 0], 0.8],
    engine_right: [rivalRig.shin_right, [0.14, -0.22, -0.22], [-1.32, 0, 0], 0.8],
  })
  const dust = makeBurst(group, [-1.84, ground + 0.035, 4.12], '#6ca7bb', true)
  const touchdown = makeBurst(group, [2.95, ground + 0.045, 3.65], '#c75cda', true)
  const hit = makeBurst(group, [0.51, 2.38, 4.39], '#ffbb72')
  const block = makeBurst(group, [0.29, 2.39, 4.48], '#a973ff')
  const counter = makeBurst(group, [0.67, 2.40, 4.38], '#57d8ff')
  const jab = makeBurst(group, [0.36, 2.31, 4.04], '#9aeaff')
  const landing = makeBurst(group, [-1.40, ground + 0.035, 4.58], '#f99b59', true)
  const step = makeBurst(group, [-1.84, ground + 0.055, 4.15], '#57c6ed', true)

  const impacts = [[9.37, hit], [9.92, jab], [10.92, block], [12.42, counter]]
  let time = -1
  function pose() {
    const heroForm = MathUtils.clamp((time - 3.91) / 2.06, 0, 1) * (1 - MathUtils.clamp((time - 16.51) / 1.75, 0, 1))
    const rivalForm = ease(time, 6.96, 8.31) * (1 - ease(time, 12.94, 14.12))
    const hitHero = accent(time, 9.12, 9.39, 9.72)
    const followUp = accent(time, 9.71, 9.92, 10.20)
    const hitRival = accent(time, 10.67, 10.94, 11.32)
    const finalStrike = accent(time, 12.12, 12.45, 12.94)
    const duck = ease(time, 14.33, 15.26) * (1 - ease(time, 16.02, 16.62))
    const walk = Math.max(0.5 * accent(time, 6.85, 7.77, 8.53),
      ease(time, 13.92, 14.35) * (1 - ease(time, 16.10, 16.52)))
    const ready = ease(time, 7.24, 8.43) * (1 - ease(time, 12.83, 13.69))

    heroRoot.visible = time >= 2.38
    heroRoot.position.set(track(time, [
      [2.38, -25], [2.86, -11.2], [3.32, -4.25], [3.85, -1.84], [6.8, -1.84],
      [8.52, -1.31], [9.07, -1.47], [9.39, -0.55], [9.65, -0.75], [9.93, -0.52],
      [10.47, -0.82], [10.94, -0.77], [11.37, -1.47], [12.10, -1.34], [12.45, -0.35],
      [13.45, -1.2], [14.42, -2.72], [15.65, -4.72], [16.61, -6.2],
      [18.06, -6.2], [18.55, -10.8], [19.25, -31],
    ]), ground + 0.31 * (1 - ease(heroForm, 0.10, 0.72)),
      track(time, [[2.38, 4.08], [3.35, 3.92], [3.92, 4.12], [8.44, 4.56], [11.4, 4.68], [13.45, 4.35], [15.6, 3.98]]))
    heroRoot.rotation.set(0, track(time, [
      [2.38, 1.62], [3.00, 1.30], [3.49, 1.88], [4.04, 1.48], [5.92, 1.07],
      [8.56, 1.92], [12.60, 1.98], [13.8, 0.72], [14.55, -1.56],
    ]), reduceMotion.matches ? 0 : 0.15 * accent(time, 2.72, 3.26, 4.01))
    hero.visible = heroForm > 0.03
    stance(heroRig, time, heroForm, {
      ready, walk, attackSide: time > 9.68 && time < 10.26 ? 1 : -1,
      wind: Math.max(accent(time, 8.61, 9.08, 9.34), accent(time, 11.65, 12.08, 12.36)),
      punch: Math.max(hitHero, followUp, finalStrike),
      guard: accent(time, 10.21, 10.79, 11.45),
      recoil: accent(time, 10.93, 11.14, 11.62),
      duck: Math.max(duck, 0.62 * accent(time, 11.48, 12.07, 12.44), 0.44 * accent(time, 5.12, 5.53, 5.97)),
      uppercut: finalStrike, inspect: accent(time, 5.94, 6.47, 7.38),
    })
    fold(heroRoot, heroMoves, heroForm)

    rivalRoot.visible = time >= 5.82 && time < 14.95
    rivalRoot.position.set(track(time, [
      [5.82, 23], [6.34, 11.2], [7.03, 4.70], [8.44, 2.95], [8.94, 1.74], [9.4, 1.28],
      [9.66, 1.61], [9.96, 1.28], [10.48, 2.08], [10.93, 1.09], [11.39, 1.47], [12.45, 1.37], [13.16, 3.4],
      [13.86, 5.45], [14.34, 11.5], [14.95, 27],
    ]), track(time, [[5.82, 6.6], [6.6, 3.92], [7.3, 1.62], [8.44, ground],
      [10.48, ground], [10.74, 0.26], [10.99, ground], [12.43, ground], [12.97, 1.52], [13.26, 1.65], [13.86, 2.78], [14.95, 8.3]]),
      track(time, [[5.82, 5.9], [7.9, 3.65], [9.4, 3.73], [12.45, 3.71], [14.95, 7.8]]))
    rivalRoot.rotation.set(track(time, [[5.82, 0.22], [8.40, 0], [13.0, -0.19], [14.95, -0.19]]),
      track(time, [[5.82, -1.40], [7.4, -1.16], [12.55, -1.13], [13.96, 1.35], [14.95, 1.39]]),
      reduceMotion.matches ? 0 : track(time, [[5.82, 0.38], [6.42, -0.26], [7.26, 0.31], [8.4, 0]]))
    rival.visible = rivalForm > 0.03
    stance(rivalRig, time, rivalForm, {
      ready, attackSide: 1, punch: hitRival, wind: accent(time, 10.05, 10.58, 10.92),
      guard: accent(time, 8.81, 9.29, 9.78),
      recoil: Math.max(0.58 * accent(time, 9.38, 9.58, 9.85), accent(time, 9.92, 10.13, 10.45),
        accent(time, 12.43, 12.81, 13.58)),
      duck: 0.51 * accent(time, 8.20, 8.46, 8.84),
      walk: 0.54 * accent(time, 8.5, 8.88, 9.4),
    })
    fold(rivalRoot, jetMoves, rivalForm)

    dust(time - 3.38)
    touchdown(time - 8.39)
    for (const [at, burst] of impacts) burst(time - at)
    step(time - 5.53)
    landing(time - 11.31)
  }

  function reset() {
    group.visible = false
    time = -1
  }

  return {
    start() { time = 0; group.visible = true; pose() },
    reset,
    preload(renderer, scene, camera) {
      time = 9.40
      pose()
      time = -1
      return preloadScene(renderer, scene, camera, group)
    },
    update(seconds) {
      if (time < 0) return
      seconds *= vitesse.combat
      if (impacts.some(([at]) => time < at && time + seconds >= at)) onImpact()
      time += seconds
      if (time >= duration) reset()
      else pose()
    },
    get playing() { return time >= 0 },
  }
}
