import { orage } from './config.js'
import * as THREE from 'three'

// Le tracé part de la pointe, au centre du bord inférieur de la texture.
function drawStrike(map) {
  const ctx = map.image.getContext('2d')
  ctx.clearRect(0, 0, 512, 512)
  ctx.lineJoin = 'round'
  ctx.shadowColor = '#5daaff'
  function branch(x, y, slope, count, width) {
    const path = new Path2D()
    path.moveTo(x, y)
    for (let i = 0; i < count; i++) {
      x += slope + THREE.MathUtils.randFloatSpread(19)
      y -= THREE.MathUtils.randFloat(4, 10)
      path.lineTo(x, y)
      if (width > 2 && i % 7 === 3) branch(x, y, Math.random() < .5 ? -6 : 6, 12, 1.3)
    }
    for (const [color, radius, size] of [['#498aff', 13, 2.1], ['#ddfaff', 4, 1]]) {
      ctx.shadowBlur = radius
      ctx.strokeStyle = color
      ctx.lineWidth = width * size
      ctx.stroke(path)
    }
  }
  branch(256, 480, THREE.MathUtils.randFloatSpread(2), 128, 2.9)
  ctx.shadowBlur = 0
  const spark = ctx.createRadialGradient(256, 480, 0, 256, 480, 31)
  spark.addColorStop(0, '#ffffff')
  spark.addColorStop(.12, 'rgba(125,215,255,.84)')
  spark.addColorStop(.38, 'rgba(90,165,255,.21)')
  spark.addColorStop(.72, 'rgba(60,128,255,.04)')
  spark.addColorStop(1, 'rgba(44,118,255,0)')
  ctx.fillStyle = spark
  ctx.fillRect(225, 449, 62, 62)
  map.needsUpdate = true
}

export function createLightningRod(model, studio) {
  const rod = new THREE.Group()
  rod.name = 'Paratonnerre'
  rod.position.set(-1.38, 6.11, -1.08)
  model.add(rod)
  const steel = new THREE.MeshStandardMaterial({ color: '#8198ad', metalness: .63, roughness: .34 })
  const collar = new THREE.MeshStandardMaterial({ color: '#20304a', emissive: '#68dbff', emissiveIntensity: 0 })
  function section(y, height, bottom, top, material = steel) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 10), material)
    mesh.position.y = y + height / 2
    rod.add(mesh)
  }
  section(0, .1, .2, .14)
  section(.1, .21, .085, .065)
  section(.19, .06, .095, .095, collar)
  section(.31, .56, .038, .022)
  section(.87, .055, .045, .045, collar)
  section(.925, .19, .028, .003)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const map = new THREE.CanvasTexture(canvas)
  const arc = new THREE.Sprite(new THREE.SpriteMaterial({
    map, fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  arc.name = 'Foudre · Impact sur le toit'
  arc.userData.ignoreHover = true
  arc.center.set(.5, 0)
  arc.visible = false
  studio.contactShadows.transparentMeshes.push(arc)
  const flash = new THREE.PointLight('#86caff', 0, 8)
  flash.position.y = 1.115
  rod.add(arc, flash)

  const contact = Math.max(0.001, orage.descenteFoudre)
  const up = new THREE.Vector3()
  let age = Infinity
  return {
    get pending() { return age < contact },
    get active() { return age < contact + 0.82 },
    start() {
      drawStrike(map)
      age = 0
    },
    reset() {
      age = Infinity
      arc.visible = false
      flash.intensity = collar.emissiveIntensity = 0
    },
    update(seconds, camera) {
      if (!this.active) return false
      const falling = this.pending
      age += seconds
      const after = Math.max(0, age - contact)
      const progress = THREE.MathUtils.smoothstep(age, 0, contact)
      const size = (camera.top - camera.bottom) / camera.zoom * .78
      // Révéler le canal depuis le ciel jusqu'à la pointe, sans étirer son dessin.
      const visible = Math.min(1, age / contact * 480 / 512)
      map.offset.y = 1 - visible
      map.repeat.y = visible
      arc.position.copy(flash.position)
      arc.position.addScaledVector(up.setFromMatrixColumn(camera.matrixWorld, 1), size * (480 / 512 - visible))
      arc.scale.set(size, size * visible, 1)
      arc.visible = after < .44
      arc.material.opacity = 1 - THREE.MathUtils.smoothstep(after, .06, .44)
      flash.intensity = 65 * progress ** 5 * (1 - THREE.MathUtils.smoothstep(after, 0, .53)) ** 3
      collar.emissiveIntensity = 6 * progress * (1 - THREE.MathUtils.smoothstep(after, .08, .74))
      return falling && !this.pending
    },
  }
}

