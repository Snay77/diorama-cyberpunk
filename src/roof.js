import { Box3, Vector3, Vector4 } from 'three'

// Le même profil éclaire la lentille et le haut du mur sur tout le périmètre.
function shadeRibbon(material, frame, height, origin, power, phase, motion, animated, wall) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ribbonFrame: { value: frame }, ribbonHeight: { value: height },
      ribbonOrigin: { value: origin }, ribbonPower: power, ribbonPhase: phase, ribbonMotion: motion,
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 ribbonPosition;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        ribbonPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 ribbonPosition;
        uniform vec4 ribbonFrame;
        uniform vec3 ribbonOrigin;
        uniform float ribbonHeight, ribbonPower, ribbonPhase, ribbonMotion;

        vec2 ribbonPerimeter(vec2 p) {
          float w = ribbonFrame.z - ribbonFrame.x;
          float d = ribbonFrame.w - ribbonFrame.y;
          float x = clamp(p.x - ribbonFrame.x, 0.0, w);
          float z = clamp(p.y - ribbonFrame.y, 0.0, d);
          vec4 edge = abs(vec4(p.y - ribbonFrame.w, p.x - ribbonFrame.z,
                               p.y - ribbonFrame.y, p.x - ribbonFrame.x));
          float nearest = min(min(edge.x, edge.y), min(edge.z, edge.w));
          float along = nearest == edge.x ? x : nearest == edge.y ? w + d - z :
                        nearest == edge.z ? 2.0 * w + d - x : 2.0 * w + d + z;
          return vec2(along / (2.0 * (w + d)), nearest);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 p = ribbonPosition - ribbonOrigin;
        vec2 edge = ribbonPerimeter(p.xz);
        float delta = abs(fract(edge.x) - ribbonPhase);
        float wave = 1.0 - smoothstep(0.13, 0.42, min(delta, 1.0 - delta));
        float strength = ${animated ? 'mix(0.62, 0.26 + 0.74 * wave, ribbonMotion)' : '1.0'};
        ${wall ? `
          float depth = ribbonHeight - p.y;
          float wash = (1.0 - smoothstep(0.05, 0.67, depth)) * (1.0 - smoothstep(0.02, 0.08, edge.y));
          vec3 tint = ${animated ? 'vec3(0.035, 0.64, 1.0)' : 'vec3(1.0, 0.19, 0.11)'};
          totalEmissiveRadiance += tint * vec3(0.53 + 1.8 * diffuseColor.rgb)
            * wash * strength * ribbonPower * ${animated ? '0.36' : '0.20'};
        ` : `
          totalEmissiveRadiance += strength * ribbonPower
            * ${animated ? 'vec3(0.18, 3.27, 5.1)' : 'vec3(2.5, 0.48, 0.28)'};
        `}`)
  }
  material.customProgramCacheKey = () => `ribbon-${animated}-${wall}`
  material.needsUpdate = true
}

export function createRoofLighting(model) {
  const power = { value: 0, userData: { groupe_allumage: 'toit' } }
  const phase = { value: 0 }
  const motion = { value: 1 }
  const origin = model.getWorldPosition(new Vector3())

  function apply(object, animated, wall) {
    const box = new Box3().setFromObject(object)
    const frame = new Vector4(box.min.x - origin.x, box.min.z - origin.z,
      box.max.x - origin.x, box.max.z - origin.z)
    const height = box.max.y - origin.y
    const variants = new Map()
    object.traverse((mesh) => {
      if (!mesh.isMesh) return
      const source = mesh.material
      // Toutes les sections du diffuseur utilisent un matériau animé continu.
      const key = wall ? source : object
      if (!variants.has(key)) {
        const material = source.clone()
        if (!wall) {
          material.emissiveIntensity = 0
          material.userData = {}
        }
        shadeRibbon(material, frame, height, origin, power, phase, motion, animated, wall)
        variants.set(key, material)
      }
      mesh.material = variants.get(key)
    })
  }

  for (const [lens, wall, animated] of [
    ['bas', 'Batiment_RDC', true],
    ['haut', 'Batiment_Edicule', false],
  ]) {
    const ribbon = model.children.find((object) => object.userData.ruban_toiture === lens)
    if (!ribbon) continue
    let facade
    model.traverse((object) => { if (object.userData.id_web === wall) facade = object })
    apply(ribbon, animated, false)
    if (facade) apply(facade, animated, true)
  }
  return { power, phase, motion }
}
