import { glitchs, volumes } from './config.js'
import { MathUtils } from 'three'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

const effects = {
  idle:      { duration: glitchs.dureeAmbiance, strength: 0.22, clip: 'tick', volume: volumes.glitchAmbiance },
  lightning: { duration: glitchs.dureeEclair, strength: 0.34, clip: 'tick', volume: volumes.glitchEclair },
  boot:      { duration: glitchs.dureeAllumage, strength: 0.78, clip: 'boot', volume: volumes.glitchAllumage },
  police:    { duration: glitchs.dureePolice, strength: 0.88, clip: 'boot', volume: volumes.glitchPolice },
  impact:    { duration: glitchs.dureeCombat, strength: 1.00, clip: 'hit',  volume: volumes.glitchCombat },
}

export function createGlitch(button, reduced, sound) {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, amount: { value: 0 }, frame: { value: 0 }, police: { value: false },
    },
    vertexShader: `
      varying vec2 v;
      void main() {
        v = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float amount, frame;
      uniform bool police;
      varying vec2 v;
      float hash(float x) { return fract(sin(x * 91.73 + frame * 37.1) * 43758.54); }
      void main() {
        float row = floor(v.y * 64.);
        float band = hash(row);
        float jump = step(.84, band) * (hash(row + 89.) - .5);
        float line = hash(floor(v.y * 370.));
        float shift = amount * (.068 * jump + .002 * (line - .5));
        vec2 p = vec2(clamp(v.x + shift, 0., 1.), v.y);
        vec2 split = vec2(amount * (.0025 + .012 * abs(jump)), 0.);
        vec3 rgb = vec3(texture2D(tDiffuse, p + split).r, texture2D(tDiffuse, p).g,
                        texture2D(tDiffuse, p - split).b);
        float noise = hash(floor(v.x * 47.) + 113. * floor(v.y * 170.));
        vec3 tint = police ? mix(vec3(1.,.02,.08), vec3(.04,.18,1.), step(.5, band))
                           : mix(vec3(.03,.85,1.), vec3(1.,.08,.56), step(.72, band));
        float fragments = step(.982, noise) * step(.74, line);
        rgb += tint * amount * (.11 * fragments + (police ? .06 : .022) * abs(jump));
        rgb *= 1. - .095 * amount * step(.5, fract(gl_FragCoord.y / 3.));
        gl_FragColor = vec4(rgb, 1.);
      }`,
  })
  pass.enabled = false
  let enabled = !reduced.matches
  let idle = glitchs.premier
  let pending
  let effect
  let age = 0

  function trigger(name, delay = 0) {
    const next = effects[name]
    if (!enabled || document.hidden || (effect && effect.strength > next.strength)) return
    if (delay > 0) {
      pending = { name, delay }
      idle = Math.max(idle, delay + glitchs.pauseAmbiance)
      return
    }
    effect = next
    age = 0
    pass.uniforms.police.value = name === 'police'
    sound(effect)
  }

  function setEnabled(value) {
    enabled = value
    button.setAttribute('aria-pressed', String(enabled))
    button.textContent = enabled ? 'Glitch actif' : 'Glitch inactif'
    if (!enabled) {
      pending = null
      effect = null
      pass.enabled = false
      sound(null)
    }
  }
  setEnabled(enabled)
  reduced.addEventListener('change', () => setEnabled(!reduced.matches))
  button.addEventListener('click', () => {
    setEnabled(!enabled)
    if (enabled) trigger('boot')
  })

  function update(seconds, dark, lightsOn) {
    if (!enabled) return
    if (pending?.name === 'boot' && !lightsOn) pending = null
    if (pending) {
      pending.delay -= seconds
      if (pending.delay <= 0) {
        trigger(pending.name)
        pending = null
      }
    }
    if (dark) {
      idle -= seconds
      if (idle <= 0) {
        trigger('idle')
        idle = MathUtils.randFloat(...glitchs.entreGlitchs)
      }
    }
    if (!effect) return
    const progress = age / effect.duration
    if (progress >= 1) {
      pass.enabled = false
      effect = null
      return
    }
    pass.enabled = true
    const attack = effect === effects.boot ? .3 + .7 * MathUtils.smoothstep(progress, 0, .35) : 1
    pass.uniforms.amount.value = effect.strength * attack * (1 - MathUtils.smoothstep(progress, .36, 1))
    pass.uniforms.frame.value = Math.floor(age * 24)
    age += seconds
  }
  return { pass, trigger, update }
}
