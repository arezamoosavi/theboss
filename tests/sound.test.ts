import test from 'node:test'
import assert from 'node:assert/strict'
import { dataSchema, initialData } from '../src/model'
import { deadline, defaultMix, hasAudio, presets, soundSchema } from '../src/sound/catalog'
import { loopStart, noise } from '../src/sound/engine'
import { orbits } from '../src/sound/spatial'

test('saved mixes from before the track picker keep their music and get Stillwater as the Focus choice', () => {
  const { focusMusic, ...previous } = { ...defaultMix, music: 'focus-1' }
  const restored = soundSchema.parse(previous)
  assert.equal(restored.music, 'focus-1')
  assert.equal(restored.focusMusic, 'stillwater')
  assert.equal(focusMusic, 'stillwater')
  assert.equal(soundSchema.safeParse({ ...previous, focusMusic: 'off' }).success, false)
})

test('upgrading a saved stereo mix keeps its choices and leaves motion off', () => {
  const { motion, ...oldMix } = { ...defaultMix, volume: 22, music: 'focus-1' }
  assert.deepEqual(soundSchema.parse(oldMix), { ...oldMix, motion: 'off' })
  assert.equal(motion, 'off')
  assert.equal(orbits[presets['8D'].motion].seconds, 15)
  assert.ok(!soundSchema.safeParse({ ...defaultMix, motion: 'invalid' }).success)
})
test('slow waves have a darker trough and brighter crest', () => {
  const rate = 22050
  const samples = new Float32Array(rate * 10)
  noise(samples, 'swell', rate)
  const brightness = (start: number) => {
    let power = 0
    for (let i = start * rate + 1; i < (start + 1) * rate; i++)
      power += (samples[i] - samples[i - 1]) ** 2
    return power
  }
  assert.ok(brightness(5) > brightness(0) * 8)
})

test('existing backups get a quiet default with no pulse or automatic playback', () => {
  const { sound, ...old } = initialData()
  const restored = dataSchema.parse(old)
  assert.deepEqual(restored.sound, defaultMix)
  assert.equal(sound.withSprints, false)
  for (const preset of Object.values(presets)) {
    const mix = soundSchema.parse({ ...defaultMix, ...preset })
    assert.equal(mix.pulse, 'off')
    assert.ok(hasAudio(mix))
  }
  assert.ok(!soundSchema.safeParse({ ...defaultMix, volume: 101 }).success)
  assert.ok(!soundSchema.safeParse({ ...defaultMix, music: '../../remote' }).success)
})
test('modulation needs a signal but binaural tones can play on their own', () => {
  const empty = { ...defaultMix, music: 'off', ambience: 'off' } as const
  assert.ok(!hasAudio({ ...empty, pulse: 'am-16' }))
  assert.ok(hasAudio({ ...empty, pulse: 'ears-6' }))
  assert.ok(!hasAudio({ ...defaultMix, musicLevel: 0, ambienceLevel: 0 }))
})
test('fixed timers are independent of activity boundaries and an open timer has no end', () => {
  assert.equal(deadline('activity', 45000, 2000), 45000)
  assert.equal(deadline('45', 45000, 2000), 2702000)
  assert.equal(deadline('unlimited', 45000, 2000), null)
})
test('noise gets progressively smoother from white to pink to brown', () => {
  const roughness = ['white', 'pink', 'brown'].map((color) => {
    const data = new Float32Array(48000)
    noise(data, color, 48000)
    let power = 0,
      delta = 0
    for (let i = 1; i < data.length; i++) {
      power += data[i] ** 2
      delta += (data[i] - data[i - 1]) ** 2
    }
    assert.ok(power > 1 && power < data.length * 0.1)
    return delta / power
  })
  assert.ok(roughness[0] > roughness[1] * 2 && roughness[1] > roughness[2] * 2)
})
test('loop crossfades both channels into the start and skips the blended head', () => {
  const data = [new Float32Array(8000), new Float32Array(8000)]
  data[0].fill(0.2, 0, 4000)
  data[1].fill(-0.2, 0, 4000)
  const buffer = {
    numberOfChannels: 2,
    length: 8000,
    sampleRate: 8000,
    getChannelData: (channel: number) => data[channel],
  } as AudioBuffer
  assert.equal(loopStart(buffer, 1.5), 0.25)
  for (const channel of data) {
    assert.equal(channel[6000], 0)
    assert.ok(Math.abs(channel[7999] - channel[2000]) < 0.0001)
  }
})
