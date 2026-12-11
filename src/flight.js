import { fourgon } from './config.js'
import { MathUtils, Quaternion, Vector3 } from 'three'

const hoverHeight = 0.30
const liftDuration = fourgon.decollage
const legDuration = fourgon.trajet
const turnaround = fourgon.horsChamp
const idleDelayMs = fourgon.stationnaire * 1000
const journeyDuration = liftDuration + legDuration * 2 + turnaround

// La vitesse augmente surtout après que le fourgon a quitté le socle.
function flightDistance(progress) {
  const t = MathUtils.clamp(progress, 0, 1)
  return 8 * t ** 2 + 76 * t ** 5
}

export function createFlight(vehicle, ignitionDelay, replay = () => {}) {
  const home = vehicle.position.clone()
  const homeRotation = vehicle.quaternion.clone()
  const wheelAxis = new Vector3(1, 0, 0)
  const wheelTurn = new Quaternion()
  const wheels = vehicle.children
    .filter((wheel) => wheel.userData.inclinaison_antigravite)
    .map((wheel) => ({
      wheel,
      rest: wheel.quaternion.clone(),
      tilt: wheel.userData.inclinaison_antigravite * Math.PI * 0.42,
    }))

  let powered = false
  let hovering = false
  let height = 0
  let hoverTime = 0
  let launchAt = Infinity
  let trip = null
  let interlude

  function setPower(on) {
    powered = on
    hovering = on && trip !== null
    launchAt = on && trip === null ? performance.now() + ignitionDelay * 1000 : Infinity
    if (!on) {
      interlude?.reset()
      interlude = undefined
    }
  }

  function start() {
    // Le premier vol est une introduction, les suivants lancent une animation.
    const fromHover = hovering
    hovering = true
    launchAt = Infinity
    trip = height === 1 ? liftDuration : 0
    if (fromHover) interlude = replay()
  }

  function click(raycaster) {
    if (!powered || raycaster.intersectObject(vehicle, true).length === 0) return false
    if (hovering && trip === null) start()
    return true
  }

  function update(seconds, now) {
    if (now >= launchAt) {
      seconds = Math.min(seconds, (now - launchAt) / 1000)
      start()
    }
    // Éviter qu'une image lente fasse sauter tout un morceau du trajet.
    seconds = Math.min(seconds, 0.12)

    const liftDirection = hovering || trip !== null ? 1 : -1
    height = MathUtils.clamp(height + liftDirection * seconds / liftDuration, 0, 1)
    const lift = MathUtils.smoothstep(height, 0, 1)
    hoverTime = height > 0 ? hoverTime + seconds : 0
    const bob = Math.sin(hoverTime * 2.5) * 0.036
    const bank = Math.sin(hoverTime * 1.65) * 0.018
    vehicle.position.y = home.y + (hoverHeight + bob) * lift
    vehicle.quaternion.copy(homeRotation).premultiply(wheelTurn.setFromAxisAngle(wheelAxis, bank * lift))
    for (const { wheel, rest, tilt } of wheels) {
      wheel.quaternion.copy(rest).multiply(wheelTurn.setFromAxisAngle(wheelAxis, tilt * lift))
    }

    if (trip === null) return
    trip += seconds
    const returnAt = liftDuration + legDuration + turnaround / 2
    if (trip >= returnAt && interlude?.playing) {
      trip = returnAt
      return
    }
    if (trip >= returnAt) interlude = undefined
    const travel = trip - liftDuration
    if (trip >= journeyDuration) {
      vehicle.position.x = home.x
      trip = null
      if (powered) launchAt = now + idleDelayMs
    } else if (travel < legDuration + turnaround / 2) {
      vehicle.position.x = home.x + flightDistance(travel / legDuration)
    } else {
      const returnProgress = (travel - legDuration - turnaround) / legDuration
      vehicle.position.x = home.x - flightDistance(1 - returnProgress)
    }
  }

  return {
    setPower, click, update,
    get ready() { return powered && hovering && trip === null },
  }
}
