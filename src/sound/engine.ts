import type { Mix } from './catalog'
import { spatialMix } from './spatial'

type Layer = 'music' | 'ambience'
// Request music playback on supporting phones only while the user is listening.
function audioIntent(type: 'playback' | 'auto') {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = type
  } catch {
    // Audio Session is optional. Playback still works with the browser's default.
  }
}
type Voice = { source: AudioBufferSourceNode; fade: GainNode }
type Slot = { gain: GainNode; voice?: Voice; id?: string; request?: AbortController }

// Leaky integration for brown, a bank of pinking filters for pink, and a
// full-band reference for white. Keep the three colours close in RMS level.
export function noise(samples: Float32Array, color: string, rate: number) {
  const leak = Math.exp((-2 * Math.PI * 20) / rate)
  const scale = Math.sqrt(3 * (1 - leak * leak))
  let a = 0,
    b = 0,
    c = 0,
    d = 0,
    e = 0,
    f = 0,
    g = 0,
    brown = 0
  for (let i = 0; i < samples.length; i++) {
    const w = 2 * Math.random() - 1
    if (color === 'white') samples[i] = 0.047 * w * Math.sqrt(3)
    else if (color === 'brown') {
      brown = leak * brown + w * scale
      samples[i] = 0.095 * brown
    } else {
      // Paul Kellet's refined approximation to a 1/f power spectrum.
      a = 0.99886 * a + w * 0.0555179
      b = 0.99332 * b + w * 0.0750759
      c = 0.969 * c + w * 0.153852
      d = 0.8665 * d + w * 0.3104856
      e = 0.55 * e + w * 0.5329522
      f = -0.7616 * f - w * 0.016898
      const pink = 0.037 * (a + b + c + d + e + f + g + w * 0.5362)
      if (color === 'swell') {
        // Dark, continuous low wash with a brighter crest every ten seconds.
        const crest = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (10 * rate))
        brown = leak * brown + w * scale
        samples[i] = 0.055 * brown + (0.05 + 0.72 * crest * crest) * pink
      } else samples[i] = pink
      g = w * 0.115926
    }
  }
}

// Blend the head into the tail in place, then loop to the first unblended
// sample. The audio render thread can repeat even if UI timers are throttled.
export function loopStart(buffer: AudioBuffer, seconds: number) {
  const size = Math.min(Math.floor(seconds * buffer.sampleRate), Math.floor(buffer.length / 4))
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel)
    for (let i = 0; i < size; i++) {
      const index = buffer.length - size + i,
        theta = ((i / size) * Math.PI) / 2
      samples[index] = Math.cos(theta) * samples[index] + Math.sin(theta) * samples[i]
    }
  }
  return size / buffer.sampleRate
}

function retire(voice: Voice | undefined, time: number) {
  if (!voice) return
  voice.fade.gain.setTargetAtTime(0, time, 0.07)
  voice.source.stop(time + 0.55)
}

export class SoundEngine {
  private readonly context = new AudioContext()
  private readonly master = this.context.createGain()
  private readonly envelope = this.context.createGain()
  private readonly tremolo = this.context.createGain()
  private readonly motion = spatialMix(this.context, this.tremolo, this.master)
  private readonly depth = this.context.createGain()
  private readonly lfo = this.context.createOscillator()
  private readonly tones = this.context.createGain()
  private readonly pair = [this.context.createOscillator(), this.context.createOscillator()]
  private readonly slots: Record<Layer, Slot> = {
    music: { gain: this.context.createGain() },
    ambience: { gain: this.context.createGain() },
  }
  private closed = false
  private revision = 0
  private playing = false
  private resuming = false
  private suspendTimer?: number

  constructor(
    private report: (state: 'loading' | 'playing' | 'paused' | 'error', missing?: Layer[]) => void,
  ) {
    const ctx = this.context
    // Music and environmental sound share one optional amplitude modulator.
    this.slots.music.gain.connect(this.tremolo)
    this.slots.ambience.gain.connect(this.tremolo)
    this.depth.gain.value = 0
    this.lfo.connect(this.depth).connect(this.tremolo.gain)
    this.lfo.start()

    // Binaural mode sends one quiet carrier to each ear, without modulating the mix.
    const stereo = ctx.createChannelMerger(2)
    this.tones.gain.value = 0
    this.pair.forEach((tone, i) => {
      tone.connect(stereo, 0, i)
      tone.start()
    })
    stereo.connect(this.tones).connect(this.master)
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 26
    filter.Q.value = -3
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -7
    limiter.knee.value = 6
    limiter.ratio.value = 12
    limiter.attack.value = 0.003
    limiter.release.value = 0.23
    this.master.gain.value = 0
    this.envelope.gain.value = 0
    this.master.connect(filter).connect(limiter).connect(this.envelope).connect(ctx.destination)
    ctx.onstatechange = () => {
      // A late suspension event from the previous pause can arrive during resume.
      if (this.playing && !this.closed && !this.resuming && ctx.state !== 'running') this.pause()
    }
  }
  private async setLayer(layer: Layer, id: string) {
    const slot = this.slots[layer],
      ctx = this.context
    if (slot.id === id) return
    slot.request?.abort()
    const request = new AbortController()
    slot.request = request
    slot.id = id
    if (id === 'off') {
      retire(slot.voice, ctx.currentTime)
      slot.voice = undefined
      return
    }
    let buffer: AudioBuffer
    if (['white', 'brown', 'pink', 'swell'].includes(id)) {
      buffer = ctx.createBuffer(2, ctx.sampleRate * (id === 'swell' ? 11.5 : 12), ctx.sampleRate)
      for (let i = 0; i < 2; i++) noise(buffer.getChannelData(i), id, ctx.sampleRate)
    } else {
      try {
        const response = await fetch('/audio/' + id + '.mp3', { signal: request.signal })
        if (!response.ok) throw new Error('Missing audio')
        buffer = await ctx.decodeAudioData(await response.arrayBuffer())
      } catch {
        if (request.signal.aborted) return
        retire(slot.voice, ctx.currentTime)
        slot.voice = undefined
        slot.id = undefined
        return
      }
    }
    if (this.closed || request.signal.aborted) return
    const source = ctx.createBufferSource(),
      fade = ctx.createGain()
    source.buffer = buffer
    source.loop = true
    source.loopStart = loopStart(
      buffer,
      layer === 'ambience' || id === 'glass-tide' ? 1.5 : id === 'night-train' ? 0.003 : 0.025,
    )
    fade.gain.value = 0
    source.connect(fade).connect(slot.gain)
    source.onended = () => {
      source.disconnect()
      fade.disconnect()
    }
    fade.gain.setTargetAtTime(1, ctx.currentTime, 0.12)
    source.start()
    retire(slot.voice, ctx.currentTime)
    slot.voice = { source, fade }
  }
  levels(m: Mix) {
    const t = this.context.currentTime
    this.motion(m.motion)
    this.master.gain.setTargetAtTime(m.volume / 100, t, 0.05)
    this.slots.music.gain.gain.setTargetAtTime(m.musicLevel / 100, t, 0.04)
    this.slots.ambience.gain.gain.setTargetAtTime(m.ambienceLevel / 100, t, 0.04)
    const [mode, hz] = m.pulse.split('-')
    const rate = Number(hz) || 0
    const depth = mode === 'am' ? 0.12 : 0
    this.tremolo.gain.setTargetAtTime(1 - depth, t, 0.06)
    this.depth.gain.setTargetAtTime(depth, t, 0.06)
    this.lfo.frequency.setTargetAtTime(rate, t, 0.06)
    this.tones.gain.setTargetAtTime(mode === 'ears' ? 0.018 : 0, t, 0.08)
    this.pair.forEach((tone, i) => tone.frequency.setTargetAtTime(200 + (i - 0.5) * rate, t, 0.08))
  }
  private loading: Partial<Record<Layer, Promise<void>>> = {}
  async play(m: Mix, end: number | null) {
    const ctx = this.context,
      rev = ++this.revision
    clearTimeout(this.suspendTimer)
    this.playing = true
    this.report('loading')
    try {
      // Call resume synchronously from the tap, before any network work on iOS.
      audioIntent('playback')
      this.resuming = true
      const resume = ctx.resume()
      this.levels(m)
      for (const layer of ['music', 'ambience'] as const) {
        if (this.slots[layer].id !== m[layer]) this.loading[layer] = this.setLayer(layer, m[layer])
      }
      const loaded = Promise.all(Object.values(this.loading))
      await Promise.all([
        resume.then(() => {
          if (this.closed || rev !== this.revision) return
          this.resuming = false
          // Let generated noise and cached layers play while the other layer loads.
          this.schedule(end)
        }),
        loaded,
      ])
      if (this.closed || rev !== this.revision || !this.playing) return
      if (ctx.state !== 'running') throw new Error('Interrupted')
      const missing = (['music', 'ambience'] as const).filter(
        (layer) => this.slots[layer].id !== m[layer],
      )
      const audible =
        (this.slots.music.voice && m.musicLevel) ||
        (this.slots.ambience.voice && m.ambienceLevel) ||
        m.pulse.startsWith('ears')
      if (!audible) throw new Error('No playable layer')
      this.report('playing', missing)
    } catch {
      if (rev === this.revision && !this.closed) {
        this.dispose()
        this.report('error')
      }
    }
  }
  schedule(end: number | null) {
    const param = this.envelope.gain,
      t = this.context.currentTime
    param.cancelScheduledValues(t)
    param.setValueAtTime(param.value, t)
    if (!this.playing) return
    const remaining = end === null ? Infinity : Math.max(0, (end - Date.now()) / 1000)
    const rise = Math.min(0.32, remaining / 3)
    param.linearRampToValueAtTime(1, t + rise)
    if (end !== null) {
      param.setValueAtTime(1, t + Math.max(rise, remaining - 6))
      param.linearRampToValueAtTime(0, t + remaining)
    }
  }
  pause() {
    audioIntent('auto')
    this.playing = false
    ++this.revision
    const ctx = this.context
    this.envelope.gain.cancelScheduledValues(ctx.currentTime)
    this.envelope.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    this.suspendTimer = window.setTimeout(() => {
      if (!this.closed && !this.playing) void ctx.suspend()
    }, 180)
    this.report('paused')
  }
  dispose() {
    if (this.closed) return
    this.closed = true
    audioIntent('auto')
    clearTimeout(this.suspendTimer)
    this.context.onstatechange = null
    for (const slot of Object.values(this.slots)) slot.request?.abort()
    const gain = this.envelope.gain
    gain.cancelScheduledValues(this.context.currentTime)
    gain.setTargetAtTime(0, this.context.currentTime, 0.025)
    window.setTimeout(() => void this.context.close(), 160)
  }
}
