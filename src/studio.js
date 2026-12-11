import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'

class ContactShadows extends GTAOPass {
  transparentMeshes = []

  setSize(width, height) {
    super.setSize(Math.max(1, Math.round(width * 0.6)), Math.max(1, Math.round(height * 0.6)))
  }

  render(renderer, writeBuffer, readBuffer) {
    // Les vitres et faisceaux ne doivent pas créer d'ombres de contact.
    const visible = this.transparentMeshes.filter((mesh) => mesh.visible)
    for (const mesh of visible) mesh.visible = false
    try {
      super.render(renderer, writeBuffer, readBuffer)
    } finally {
      for (const mesh of visible) mesh.visible = true
    }
  }
}

export function createStudio(scene, camera) {
  const contactShadows = new ContactShadows(scene, camera)
  // Réutiliser la profondeur des ombres pour fondre les faisceaux contre les murs.
  const beams = new RenderPass(new THREE.Scene(), camera)
  beams.clear = false
  contactShadows.blendIntensity = 0.72
  contactShadows.updateGtaoMaterial({ radius: 0.55, thickness: 0.4, samples: 12 })
  contactShadows.updatePdMaterial({ radius: 4, samples: 8 })

  const sky = new THREE.HemisphereLight('#799bb7', '#302d3b', 0.17)
  scene.add(sky)
  const key = new THREE.DirectionalLight('#a8c9fa', 0.62)
  key.position.set(1, 13, 7)
  key.target.position.y = 1.6
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 31 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.045
  key.shadow.bias = -0.00013
  key.shadow.radius = 7
  key.shadow.intensity = 0.68
  scene.add(key, key.target)

  const teal = new THREE.PointLight('#41aece', 40, 24)
  teal.position.set(-5, 5, 6)
  scene.add(teal)
  const copper = new THREE.SpotLight('#ff795f', 124, 30, 0.8, 0.8)
  copper.position.set(8, 5.5, -4.5)
  copper.target.position.set(1, 1.8, 0)
  scene.add(copper, copper.target)

  function addBase(size) {
    const thickness = 0.24
    const plate = new THREE.Mesh(
      new RoundedBoxGeometry(size.x + 0.44, thickness, size.z + 0.44, 2, 0.075),
      new THREE.MeshStandardMaterial({ color: '#161d29', roughness: 0.44, metalness: 0.25 }),
    )
    plate.name = 'Plaque de présentation'
    plate.position.y = -thickness / 2 + 0.003
    plate.castShadow = plate.receiveShadow = true
    scene.add(plate)

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: '#070a12', roughness: 0.66, metalness: 0.02 }),
    )
    floor.name = 'Fond de studio'
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -thickness
    floor.receiveShadow = true
    scene.add(floor)
    return [plate, floor]
  }

  function setDaylight(level) {
    sky.intensity = 0.17 * level
    key.intensity = 0.62 * level
    teal.intensity = 40 * level
    copper.intensity = 124 * level
    scene.environmentIntensity = 0.16 * level
  }

  return { contactShadows, beams, addBase, setDaylight }
}
