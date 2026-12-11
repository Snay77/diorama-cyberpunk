import { police, vitesse } from './config.js'
import { Group, MathUtils, SpotLight } from 'three'
import { preloadScene } from './preload.js'

const startArrival = police.arrivee
const stop = police.arret
const depart = police.depart
const exit = police.sortie

export function createPolicePatrol(model, garage, reduceMotion) {
  const car = model.children.find((object) => object.userData.patrouille_police)
  if (!car) return

  const group = new Group()
  group.name = 'Police · Patrouille'
  model.add(group)
  group.add(car)
  car.rotation.order = 'YXZ'
  const colors = ['#fa2150', '#2775ff']
  const lenses = { rouge: new Set(), bleu: new Set() }
  car.traverse((part) => {
    part.userData.ignoreHover = true
    if (!part.isMesh) return
    for (const material of [part.material].flat()) {
      lenses[material.userData.gyro_police]?.add(material)
    }
  })
  const beacons = colors.map((color) => new SpotLight(color, 0, 7.9, 0.94, 0.78))
  const engines = new SpotLight('#55c4fa', 0, 3.3, 0.8, 0.82)
  const searchlight = new SpotLight('#e5eeff', 0, 8.2, 0.28, 0.76)
  for (const light of [...beacons, engines, searchlight]) group.add(light, light.target)

  let time = -1
  function reset() {
    time = -1
    group.visible = false
  }
  reset()

  function pose() {
    group.visible = time >= startArrival
    if (!group.visible) return

    const approach = MathUtils.smoothstep(time, startArrival, stop)
    const chase = MathUtils.clamp((time - depart) / (exit - depart), 0, 1)
    const climb = MathUtils.smoothstep(chase, 0, 0.76)
    const bob = 0.06 * Math.sin(time * 5.2) + 0.026 * Math.sin(time * 8.7)
    car.position.set(-25 + 26.75 * approach + 39 * chase ** 2,
      0.58 + 1.65 * (1 - approach) + 3.4 * climb + bob,
      4.0 + 1.30 * (1 - approach) + 5.9 * chase ** 2)
    car.rotation.set(0.055 * Math.sin(time * 3.5) + 0.16 * climb,
      Math.PI / 2 + 0.1 * Math.sin(Math.PI * approach) - 0.19 * climb,
      -0.07 * Math.sin(time * 4.1) - 0.13 * Math.sin(Math.PI * climb))

    // Deux rotations douces laissent les reflets lisibles sur la route mouillée.
    const sweep = Math.sin(time * Math.PI * 2 * 1.05)
    const relief = reduceMotion.matches ? [0.46, 0.42] : [0.5 + 0.5 * sweep, 0.5 - 0.5 * sweep]
    const fade = 1 - MathUtils.smoothstep(chase, 0.23, 0.73)
    for (const [index, light] of beacons.entries()) {
      const side = index === 0 ? 1 : -1
      const pulse = relief[index] ** 1.7
      light.intensity = (7 + 58 * pulse) * fade
      light.position.copy(car.position)
      light.position.y += 1.35
      light.position.z += 0.25 * side
      light.target.position.set(car.position.x + side * (0.85 + 2.4 * (pulse - 0.5)),
        0.1 + 1.35 * pulse, car.position.z - 3.7)
      for (const lens of lenses[index === 0 ? 'rouge' : 'bleu']) {
        lens.emissiveIntensity = 0.52 + 6.5 * pulse
      }
    }
    engines.position.copy(car.position)
    engines.target.position.set(car.position.x, -0.18, car.position.z)
    engines.intensity = 9.5 * fade

    // Le projecteur balaie le rideau fermé, puis le seuil du bar.
    const inspection = MathUtils.smoothstep(time, 4.06, 5.79)
    const garageX = garage?.center.x ?? 1.12
    searchlight.position.copy(car.position)
    searchlight.position.y += 0.9
    searchlight.target.position.set(MathUtils.lerp(garageX, -2.77, inspection),
      MathUtils.lerp(0.98, 1.4, inspection), MathUtils.lerp(garage?.center.z ?? 0, 0.45, inspection))
    searchlight.intensity = 47 * MathUtils.smoothstep(time, 2.44, 3.18)
      * (1 - MathUtils.smoothstep(time, 6.35, 7.43))
  }

  return {
    start() { time = 0; pose() },
    reset,
    preload(renderer, scene, camera) { return preloadScene(renderer, scene, camera, group) },
    update(seconds) {
      if (time < 0) return
      time += seconds * vitesse.police
      if (time >= exit) reset()
      else pose()
    },
    get playing() { return time >= 0 },
    get lockdown() { return time >= police.fermetureBar && time < police.reouvertureBar },
    get beamLevel() {
      return 1 - MathUtils.smoothstep(time, 3.15, 4.65) + MathUtils.smoothstep(time, 8.5, 10.3)
    },
    lightLevel(group, start) {
      const indoors = group === 'fenetre' || group === 'entree'
      const cut = indoors ? 3.92 : 4.39 + start * 0.00022
      const restart = 8.5 + start * 0.00085
      return 1 - MathUtils.smoothstep(time, cut, cut + 0.37)
        * (1 - MathUtils.smoothstep(time, restart, restart + 0.47))
    },
  }
}
