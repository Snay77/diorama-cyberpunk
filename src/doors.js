import { lumieres } from './config.js'
import { Box3, Group, MathUtils, Vector3 } from 'three'

export function createGarageDoor(model) {
  let shutter
  let sign
  model.traverse((object) => {
    if (object.userData.id_web === 'Rideau_Metallique_Garage') shutter = object
    if (object.userData.id_web === 'Garage_Marquage_07') sign = object
  })
  if (!shutter) return

  const origin = model.getWorldPosition(new Vector3())
  const door = new Box3().setFromObject(shutter).translate(origin.negate())
  const center = door.getCenter(new Vector3())
  const roller = new Group()
  roller.name = 'Garage · Enroulement du rideau'
  roller.position.set(center.x, door.max.y, center.z)
  model.add(roller)
  roller.attach(shutter)
  if (sign) roller.attach(sign)

  return {
    center,
    open(amount) { roller.scale.y = 1 - amount * 0.97 },
  }
}

export function createBarDoor(model) {
  let hinge
  const lights = []
  model.traverse((object) => {
    if (object.userData.porte_bar) hinge = object
    if (object.isSpotLight && object.userData.groupe_allumage === 'entree') lights.push(object)
  })
  if (!hinge) return

  const openAngle = hinge.rotation.y
  hinge.rotation.y = 0
  let opened = true
  let progress = 0
  return {
    contains(object) {
      for (let part = object; part; part = part.parent) {
        if (part === hinge) return true
      }
      return false
    },
    toggle() { opened = !opened },
    prepareOpening() { opened = true },
    update(seconds, powered, lockdown, instant) {
      const target = powered && opened && !lockdown ? 1 : 0
      const next = instant ? target : MathUtils.clamp(progress + Math.sign(target - progress) * seconds / lumieres.porteBar, 0, 1)
      if (next === progress) return
      progress = next
      hinge.rotation.y = openAngle * MathUtils.smoothstep(progress, 0, 1)
      for (const light of lights) light.shadow.needsUpdate = true
    },
  }
}
