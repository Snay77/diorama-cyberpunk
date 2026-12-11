import { lumieres } from './config.js'
import * as THREE from 'three'
import { createWeather } from './weather.js'

const smooth = THREE.MathUtils.smoothstep

// Les deux espaces du maillage délimitent B, A et R sur l'axe X local.
function createSign(model, onFlicker) {
  const glow = { value: new THREE.Vector3() }
  model.traverse(({ material }) => {
    if (material?.name !== 'NEON_TOIT_BAR') return
    material.onBeforeCompile = (shader) => {
      shader.uniforms.flicker = glow
      shader.vertexShader = 'varying float letterX;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nletterX = position.x;')
      shader.fragmentShader = 'varying float letterX; uniform vec3 flicker;\n' + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float power = letterX < -0.25 ? flicker.x : (letterX < 0.245 ? flicker.y : flicker.z);
        totalEmissiveRadiance += vec3(1., 0.17, 0.055) * power;`)
    }
  })
  const patterns = [
    [0, 1.5, 0], [0, 0.85, 0], [0.35, 0, 0.2], [1, 0, 0],
    [0, 0, 1.1], [0.85, 0.4, 0], [0, 1.2, 0.45], [0.75, 1.5, 0.9],
  ]
  const random = THREE.MathUtils.randFloat
  let pattern = patterns[0]
  let remaining = 1
  let age = 0
  let duration = lumieres.premierClignotement
  let strength = 1
  return (seconds, fade, reduced) => {
    if (reduced) return glow.value.set(0, 0.38 * (1 - fade), 0)
    if (fade === 1) return glow.value.setScalar(0)
    const starting = age <= 0 && age + seconds > 0
    age += seconds
    if (age >= duration) {
      if (remaining === 0) {
        pattern = patterns[THREE.MathUtils.randInt(0, patterns.length - 1)]
        remaining = THREE.MathUtils.randInt(1, 4)
        age = -random(...lumieres.entreSeries)
      } else {
        age = -random(...lumieres.entreClignotements)
      }
      remaining--
      duration = remaining ? random(...lumieres.flashCourt) : random(...lumieres.flashFinal)
      strength = random(0.58, 1.25)
    }
    if (starting) onFlicker(duration, Math.max(...pattern) * strength * (1 - fade))
    const pulse = smooth(age, 0, 0.045) * (1 - smooth(age, duration - 0.1, duration))
    glow.value.fromArray(pattern).multiplyScalar(strength * pulse * (1 - fade))
  }
}

// Le projecteur éclaire les surfaces. Un voile orienté vers la caméra révèle le faisceau.
function searchlight(scene, studio, from, start, end, color, intensity = 470) {
  const spot = new THREE.SpotLight(color, 0, 32, 0.155, 1)
  spot.position.fromArray(from)
  const first = new THREE.Vector3(...start)
  const last = new THREE.Vector3(...end)
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        tint: { value: spot.color }, power: { value: 0 },
        depthMap: { value: studio.contactShadows.depthTexture },
        depthRange: { value: studio.beams.camera.far - studio.beams.camera.near },
      },
      vertexShader: `
        varying vec2 v;
        varying vec2 screenUV;
        void main() {
          mat4 mvp = projectionMatrix * modelViewMatrix;
          vec4 source = mvp * vec4(0., 0., 0., 1.);
          vec4 target = mvp * vec4(0., 1., 0., 1.);
          // Prolonger le cône au-delà du cadre, même en dézoomant.
          vec2 dir = source.xy - target.xy;
          float span = max(abs(dir.x), abs(dir.y));
          float extra = max(0., (1.35 + max(abs(target.x), abs(target.y))) / max(span, 0.001) - 1.);
          v = vec2(uv.x, mix(-extra, 1., uv.y));
          gl_Position = mvp * vec4(position, 1.);
          gl_Position.xy += dir * extra * (1. - uv.y);
          gl_Position.z = clamp(mix(source.z, target.z, v.y), -0.999, 0.999);
          screenUV = gl_Position.xy * 0.5 + 0.5;
        }`,
      fragmentShader: `
        varying vec2 v;
        varying vec2 screenUV;
        uniform sampler2D depthMap;
        uniform float depthRange;
        uniform vec3 tint;
        uniform float power;
        void main() {
          float gap = (texture2D(depthMap, screenUV).x - gl_FragCoord.z) * depthRange;
          float visibility = smoothstep(-1.35, 1.35, gap);
          float width = 0.19 + 0.81 * smoothstep(-0.25, 1., v.y);
          float r = (2. * v.x - 1.) / width;
          float edge = exp(-3.5 * r * r) * (1. - smoothstep(0.78, 1., abs(r)));
          float haze = (1. - smoothstep(0.56, 1., v.y)) * (1.24 - max(0., v.y));
          gl_FragColor = vec4(tint, power * edge * haze * visibility);
        }`,
    }))
  beam.position.copy(spot.position)
  beam.visible = false
  beam.frustumCulled = false
  studio.beams.scene.add(beam)
  scene.add(spot, spot.target)
  const axis = new THREE.Vector3()
  const side = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  return (t, view, index, level) => {
    const power = smooth(t, 0, 0.2) * (1 - 0.73 * smooth(t, 1.68, 3.2)) * level
    spot.intensity = intensity * power
    beam.visible = power > 0
    if (!beam.visible) return
    spot.target.position.lerpVectors(first, last, smooth(t, 0.05, 1.64))
    const drift = smooth(t, 1.3, 3.2)
    spot.target.position.x += drift * 1.35 * Math.sin(t * (0.68 + index * 0.11) + index * 2)
    spot.target.position.z += drift * 0.87 * Math.cos(t * (0.51 + index * 0.08))
    axis.subVectors(spot.target.position, spot.position)
    const length = axis.length()
    axis.normalize()
    side.crossVectors(axis, view).normalize()
    normal.crossVectors(side, axis)
    beam.quaternion.setFromRotationMatrix(basis.makeBasis(side, axis, normal))
    beam.scale.set(length * Math.tan(spot.angle), length, 1)
    beam.material.uniforms.power.value = 0.19 * power
  }
}

export function createNight(scene, studio, model, onStrike, onFlicker) {
  const updateSign = createSign(model, onFlicker)
  const fog = scene.fog = new THREE.Fog('#111c30')
  const weather = createWeather(scene, studio, onStrike)
  const view = new THREE.Vector3()
  const lights = [
    searchlight(scene, studio, [-11, 10, 5], [-8, 0, 4], [1, 1, 2], '#87bcff'),
    searchlight(scene, studio, [10, 11, -6], [7, 0, -6], [-2, 4, -2], '#bbcfff'),
    searchlight(scene, studio, [5, 21, 10], [4, 0, 8], [-1, 0, 1.5], '#daeaff', 1450),
  ]
  let elapsed = 0
  return {
    start() { elapsed = 0 },
    update(camera, target, level, on, seconds, reduced, beamLevel = 1, charging = false) {
      const fade = smooth(level, 0, 1)
      studio.setDaylight(0.038 + 0.962 * fade)
      const distance = camera.position.distanceTo(target)
      fog.near = distance - 10 + 5 * fade
      fog.far = fog.near + 19 + 39 * fade
      weather(camera, target, seconds, fade, reduced, charging)
      updateSign(seconds, fade, reduced)
      if (on) elapsed = reduced ? 4 : elapsed + seconds
      camera.getWorldDirection(view)
      lights.forEach((light, i) => light(elapsed - i * lumieres.entreProjecteurs, view, i, on ? beamLevel : fade))
    },
  }
}
