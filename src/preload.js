import { WebGLRenderTarget } from 'three'

export async function preloadScene(renderer, scene, camera, group) {
  const target = new WebGLRenderTarget(32, 32)
  function offscreen(draw) {
    const previous = renderer.getRenderTarget()
    const visibility = group.visible
    group.visible = true
    renderer.setRenderTarget(target)
    try {
      return draw()
    } finally {
      renderer.setRenderTarget(previous)
      group.visible = visibility
    }
  }

  try {
    await offscreen(() => renderer.compileAsync(scene, camera))
    // Un premier rendu charge aussi les buffers et les programmes d'ombre.
    offscreen(() => renderer.render(scene, camera))
    scene.traverse((object) => {
      if (object.shadow?.autoUpdate === false) object.shadow.needsUpdate = true
    })
  } finally {
    target.dispose()
  }
}
