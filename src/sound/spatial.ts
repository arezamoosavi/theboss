import type { Mix } from './catalog'

export const orbits = {
  drift: { seconds: 30, amount: 0.56 },
  orbit: { seconds: 15, amount: 0.86 },
  spin: { seconds: 8, amount: 0.92 },
} as const

// This path processes music and background sound only. The binaural oscillators
// reach the master directly so each ear keeps its own frequency.
export function spatialMix(ctx: BaseAudioContext, input: AudioNode, output: AudioNode) {
  const direct = ctx.createGain()
  input.connect(direct).connect(output)
  let orbit: ReturnType<typeof createOrbit> | undefined
  let mode: Mix['motion'] = 'off'
  let release: number | undefined
  return (next: Mix['motion']) => {
    if (mode === next) return
    mode = next
    clearTimeout(release)
    const t = ctx.currentTime
    if (next === 'off') {
      direct.gain.setTargetAtTime(1, t, 0.08)
      orbit?.level.gain.setTargetAtTime(0, t, 0.08)
      release = window.setTimeout(() => {
        orbit?.dispose()
        orbit = undefined
      }, 700)
      return
    }
    const { seconds, amount } = orbits[next]
    orbit ??= createOrbit(ctx, input, output)
    orbit.setPeriod(seconds)
    // Keep some of the original stereo field to anchor the low end.
    direct.gain.setTargetAtTime(Math.cos((amount * Math.PI) / 2), t, 0.08)
    orbit.level.gain.setTargetAtTime(Math.sin((amount * Math.PI) / 2), t, 0.08)
  }
}

function createOrbit(ctx: BaseAudioContext, input: AudioNode, output: AudioNode) {
  const level = ctx.createGain()
  level.gain.value = 0
  level.connect(output)
  const x = ctx.createOscillator()
  const z = ctx.createOscillator()
  // The listener faces -Z. A sine and negative cosine trace a unit circle,
  // both driven by audio time so a background tab never needs animation frames.
  z.setPeriodicWave(ctx.createPeriodicWave([0, -1], [0, 0], { disableNormalization: true }))
  const panner = ctx.createPanner()
  panner.rolloffFactor = 0
  panner.panningModel = 'HRTF'
  panner.positionY.value = 0.1
  x.connect(panner.positionX)
  z.connect(panner.positionZ)
  input.connect(panner).connect(level)
  const start = ctx.currentTime
  x.start(start)
  z.start(start)
  return {
    level,
    setPeriod(seconds: number) {
      const time = ctx.currentTime
      x.frequency.setValueAtTime(1 / seconds, time)
      z.frequency.setValueAtTime(1 / seconds, time)
    },
    dispose() {
      input.disconnect(panner)
      x.stop()
      z.stop()
      level.disconnect()
    },
  }
}
