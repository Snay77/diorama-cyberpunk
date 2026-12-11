import { orage } from './config.js'
import * as THREE from 'three'

// Une seule géométrie pour toute la pluie. Les gouttes tombent à des vitesses différentes.
function createRain() {
  const positions = []
  for (let i = 0; i < 3600; i++) {
    const x = THREE.MathUtils.randFloatSpread(36)
    const z = THREE.MathUtils.randFloatSpread(36)
    const seed = Math.random()
    positions.push(x, seed, z, x, seed + 2, z)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const rain = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, brightness: { value: 0 } },
    vertexShader: `
      uniform float time;
      varying float strength;
      void main() {
        float tail = step(1.5, position.y);
        float seed = position.y - 2. * tail;
        float speed = fract(position.x * 17.31 + position.z * 41.73);
        float h = fract(seed - time * (.46 + .25 * speed));
        float y = h * 18. - .24 + tail * (.09 + .13 * speed);
        vec3 p = vec3(position.x - y * .115, y, position.z + y * .035);
        strength = (1. - .92 * tail) * (.28 + .72 * speed)
          * (1. - smoothstep(7., 17., length(p.xz))) * (1. - smoothstep(.78, 1., h));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float brightness;
      varying float strength;
      void main() { gl_FragColor = vec4(.49, .72, 1., strength * brightness); }`,
  }))
  rain.frustumCulled = false
  rain.name = 'Pluie fine'
  return rain
}

// Redessiner les ramifications uniquement au début d'un éclair.
function drawBolt(texture) {
  const ctx = texture.image.getContext('2d')
  ctx.clearRect(0, 0, 512, 512)
  const glow = ctx.createRadialGradient(256, 150, 0, 256, 150, 252)
  glow.addColorStop(0, 'rgba(147,179,255,.32)')
  glow.addColorStop(1, 'rgba(90,118,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 512, 512)
  ctx.shadowColor = '#87bdff'
  ctx.shadowBlur = 10
  function branch(x, y, dx, steps, width) {
    const path = new Path2D()
    path.moveTo(x, y)
    for (let i = 0; i < steps; i++) {
      x += dx + THREE.MathUtils.randFloatSpread(24)
      y += THREE.MathUtils.randFloat(4, 12)
      path.lineTo(x, y)
      if (width > 1 && Math.random() < 0.13) branch(x, y, Math.random() < 0.5 ? -6 : 6, 12, 0.75)
    }
    ctx.strokeStyle = width > 1 ? '#e5f4ff' : '#9dbdff'
    ctx.lineWidth = width
    ctx.stroke(path)
  }
  branch(256, 0, THREE.MathUtils.randFloatSpread(3), 59, 2)
  ctx.globalCompositeOperation = 'destination-in'
  const fade = ctx.createLinearGradient(0, 0, 0, 512)
  fade.addColorStop(0, 'transparent')
  fade.addColorStop(0.25, 'white')
  fade.addColorStop(0.65, 'white')
  fade.addColorStop(1, 'transparent')
  ctx.fillStyle = fade
  ctx.shadowBlur = 0
  ctx.fillRect(0, 0, 512, 512)
  ctx.globalCompositeOperation = 'source-over'
  texture.needsUpdate = true
}

export function createWeather(scene, studio, onStrike) {
  const rain = createRain()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const bolt = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  bolt.name = 'Éclair lointain'
  bolt.visible = false
  const flash = new THREE.DirectionalLight('#c3d9ff', 0)
  scene.add(rain, bolt, flash)
  studio.contactShadows.transparentMeshes.push(rain, bolt)
  const baseFog = scene.fog.color.clone()
  const stormFog = new THREE.Color('#485d86')
  const view = new THREE.Vector3()
  let age = -orage.premierEclair
  return (camera, target, seconds, level, reduced, charging) => {
    rain.visible = !reduced
    if (reduced || (charging && age > -3)) age = -orage.premierEclair
    else age += seconds
    if (age > orage.dureeEclair) age = -THREE.MathUtils.randFloat(...orage.entreEclairs)
    if (age > 0 && !bolt.visible) {
      onStrike()
      drawBolt(bolt.material.map)
      const side = Math.random() < 0.5 ? -1 : 1
      camera.getWorldDirection(view)
      const height = camera.top / camera.zoom
      bolt.position.set(side * THREE.MathUtils.randFloat(.55, .81), .74, 0).unproject(camera)
      bolt.position.addScaledVector(view, camera.position.distanceTo(target) + 8 - (camera.near + camera.far) / 2)
      bolt.scale.setScalar(height * 1.18)
      flash.position.copy(bolt.position)
      flash.position.y = 12
    }
    const phase = age * 1.1 / orage.dureeEclair
    const pulse = phase < 0 ? 0 : THREE.MathUtils.smoothstep(phase, 0, .08) * Math.exp(-5 * Math.max(0, phase - .08))
    bolt.visible = pulse > 0
    bolt.material.opacity = pulse
    flash.intensity = 2.9 * pulse
    scene.fog.color.lerpColors(baseFog, stormFog, pulse)
    rain.material.uniforms.time.value += seconds
    rain.material.uniforms.brightness.value = .045 + .024 * level + .14 * pulse
  }
}
