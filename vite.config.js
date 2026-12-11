import { statSync } from 'node:fs'

// Le serveur ne fournit pas toujours Content-Length pour le modèle.
const model = new URL('./public/diorama.glb', import.meta.url)

export default {
  define: { __DIORAMA_BYTES__: statSync(model).size },
}
