export function createMusic(button) {
  const base = import.meta.env.BASE_URL + 'music/'
  const streets = new Audio(base + 'the-streets.mp3')
  const hyper = new Audio(base + 'hyper-spoiler.mp3')
  const thunder = new Audio(base + 'thunder.wav')
  const neonClips = [0, 1, 2, 3].map(i => new Audio(base + 'neon-' + i + '.wav'))
  let neon
  const clips = Object.fromEntries(['boot', 'tick', 'hit'].map(name => [name, new Audio(base + 'glitch-' + name + '.wav')]))
  let glitch
  thunder.volume = 0.18
  const rain = new Audio(base + 'rain.mp3')
  rain.loop = true
  rain.volume = 0.14
  const volume = 0.32
  streets.loop = true
  streets.volume = volume
  hyper.volume = 0
  let current = streets
  let muted = false
  let frame

  function showPlaying(playing) {
    button.textContent = playing ? 'Couper le son' : 'Activer le son'
    button.setAttribute('aria-pressed', String(playing))
  }

  async function play(track) {
    cancelAnimationFrame(frame)
    if (rain.paused) {
      rain.play().catch((error) => {
        if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
          console.warn('Lecture de la pluie impossible', error)
        }
      })
    }
    const other = track === streets ? hyper : streets
    try {
      await track.play()
    } catch (error) {
      if (track !== current || muted) return
      other.pause()
      rain.pause()
      showPlaying(false)
      if (error.name !== 'NotAllowedError') console.warn('Lecture audio impossible', error)
      return
    }
    if (track !== current || muted) return
    showPlaying(true)
    const start = performance.now()
    const from = track.volume
    const outgoing = other.volume
    function fade(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 850))
      track.volume = from + (volume - from) * t
      other.volume = outgoing * (1 - t)
      if (t < 1) frame = requestAnimationFrame(fade)
      else other.pause()
    }
    frame = requestAnimationFrame(fade)
  }

  hyper.addEventListener('ended', () => {
    if (current !== hyper || muted) return
    hyper.currentTime = 20
    play(hyper)
  })

  button.addEventListener('click', () => {
    muted = !current.paused
    if (!muted) return play(current)
    cancelAnimationFrame(frame)
    streets.pause()
    hyper.pause()
    thunder.pause()
    neon?.pause()
    glitch?.pause()
    rain.pause()
    showPlaying(false)
  })

  button.hidden = false
  play(streets)
  return {
    playNeon(duration, strength) {
      if (muted || current !== streets || current.paused || document.hidden || strength < 0.1) return
      const first = duration < 0.38 ? 0 : 2
      neon = neonClips[first + Math.floor(Math.random() * 2)]
      neon.volume = 0.08 + 0.10 * Math.min(strength, 1.5)
      neon.currentTime = 0
      neon.play().catch((error) => {
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') {
          console.warn('Lecture du néon impossible', error)
        }
      })
    },
    playGlitch(effect) {
      glitch?.pause()
      if (!effect || muted || current.paused || document.hidden) return
      glitch = clips[effect.clip]
      glitch.volume = effect.volume
      glitch.currentTime = 0
      glitch.play().catch((error) => {
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') {
          console.warn('Lecture du glitch impossible', error)
        }
      })
    },
    playThunder() {
      if (muted || current.paused || document.hidden) return
      thunder.currentTime = 0
      thunder.play().catch((error) => {
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') {
          console.warn('Lecture du tonnerre impossible', error)
        }
      })
    },
    setLights(on) {
      current = on ? hyper : streets
      if (on) neon?.pause()
      if (on) hyper.currentTime = 20
      if (!muted) play(current)
    },
  }
}
