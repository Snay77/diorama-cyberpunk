import * as THREE from 'three'

export function createBulb(scene, studio, camera, canvas) {
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16),
    new THREE.MeshBasicMaterial({ fog: false, transparent: true, depthTest: false, depthWrite: false }))
  lamp.name = 'Curseur · Sphère'
  lamp.renderOrder = 23
  lamp.visible = false
  studio.contactShadows.transparentMeshes.push(lamp)
  const light = new THREE.PointLight('#71eaff', 0, 1.85)
  scene.add(lamp, light)

  lamp.material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 n;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nn = normalMatrix * normal;')
    shader.fragmentShader = 'varying vec3 n;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec3 N = normalize(n);
      float shine = pow(max(dot(N, normalize(vec3(-.4,.5,.75))),0.), 18.);
      diffuseColor.rgb *= mix(.5, 4., pow(max(N.z,0.),3.));
      diffuseColor.rgb += pow(max(N.z,0.),4.) * .55 + shine * 3.;`)
  }

  function update(point, seconds, clickable, sample) {
    if (!point) {
      lamp.visible = false
      light.intensity = 0
      return
    }
    lamp.visible = true
    lamp.material.color.set(clickable ? '#ff64b6' : '#3bdfff')
    const power = sample(point.x, point.y, lamp.position)
    light.position.copy(lamp.position)
    light.intensity = THREE.MathUtils.damp(light.intensity, power, 16, seconds)
    lamp.quaternion.copy(camera.quaternion)
    lamp.scale.setScalar((camera.top - camera.bottom) / (camera.zoom * canvas.clientHeight))
  }
  return { update }
}
