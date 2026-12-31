import { z } from 'zod'

export const focusTracks = {
  stillwater: 'Stillwater · Soft keys',
  daybreak: 'Daybreak · Felt piano',
  ember: 'Ember · Warm beat',
}
export const focusKeys = optionKeys(focusTracks)
export function isFocusTrack(id: string): id is keyof typeof focusTracks {
  return Object.hasOwn(focusTracks, id)
}
export const otherTracks = {
  'night-train': 'Night Train · Synth',
  'glass-tide': 'Glass Tide · Ambient',
  'focus-1': 'Focus I · Warm pulse',
  'focus-2': 'Focus II · Ambient techno',
  'focus-3': 'Focus III · Slow chords',
  'calm-1': 'Horizon · Soft strings',
  'sleep-2': 'Dusk · Felt piano',
  'afterhours-2': 'Afterhours · Deep house',
  minimal: 'Momentum · Minimal techno',
}
export const music = { off: 'No music', ...focusTracks, ...otherTracks }
export const ambience = {
  off: 'No ambience',
  swell: 'Slow waves',
  brown: 'Brown noise',
  pink: 'Pink noise',
  white: 'White noise',
  cabin: 'Airplane cabin',
  shore: 'Waves on the shore',
  pebbles: 'Beach footsteps',
  rain: 'Rain on glass',
}
export const motions = {
  off: 'Off',
  drift: 'Gentle · 30 sec',
  orbit: 'Orbit · 15 sec',
  spin: 'Fast · 8 sec',
}
export const pulses = {
  off: 'Off',
  'am-8': '8 Hz · Soft pulse',
  'am-16': '16 Hz · Focus pulse',
  'am-32': '32 Hz · Fast pulse',
  'ears-6': '6 Hz · Binaural',
  'ears-10': '10 Hz · Binaural',
  'ears-16': '16 Hz · Binaural',
}
const level = z.int().min(0).max(100)
export const soundSchema = z.strictObject({
  music: z.enum(optionKeys(music)),
  focusMusic: z.enum(focusKeys).default('stillwater'),
  ambience: z.enum(optionKeys(ambience)),
  pulse: z.enum(optionKeys(pulses)),
  motion: z.enum(optionKeys(motions)).default('off'),
  musicLevel: level,
  ambienceLevel: level,
  volume: level,
  timer: z.enum(['activity', '15', '25', '45', '60', 'unlimited']),
  withSprints: z.boolean(),
})
function optionKeys<T extends Record<string, string>>(options: T) {
  return Object.keys(options) as (keyof T & string)[]
}
export type Mix = z.infer<typeof soundSchema>
export const presets = {
  Focus: {
    music: 'stillwater',
    ambience: 'brown',
    pulse: 'off',
    motion: 'off',
    musicLevel: 80,
    ambienceLevel: 23,
  },
  '8D': {
    music: 'night-train',
    ambience: 'swell',
    pulse: 'off',
    motion: 'orbit',
    musicLevel: 80,
    ambienceLevel: 20,
  },
  Rest: {
    music: 'calm-1',
    ambience: 'shore',
    pulse: 'off',
    motion: 'off',
    musicLevel: 60,
    ambienceLevel: 48,
  },
  Active: {
    music: 'minimal',
    ambience: 'off',
    pulse: 'off',
    motion: 'off',
    musicLevel: 85,
    ambienceLevel: 25,
  },
} as const
export const defaultMix: Mix = {
  ...presets.Focus,
  focusMusic: 'stillwater',
  volume: 42,
  timer: 'activity',
  withSprints: false,
}
export function mixName(m: Mix) {
  return m.music !== 'off'
    ? music[m.music].split(' · ')[0]
    : m.ambience !== 'off'
      ? ambience[m.ambience]
      : m.pulse.startsWith('ears')
        ? 'Binaural tones'
        : 'Silence'
}
export function hasAudio(m: Mix) {
  return (
    (m.music !== 'off' && m.musicLevel > 0) ||
    (m.ambience !== 'off' && m.ambienceLevel > 0) ||
    m.pulse.startsWith('ears')
  )
}
export function deadline(timer: Mix['timer'], activityEnd: number, now: number) {
  return timer === 'activity' ? activityEnd : timer === 'unlimited' ? null : now + Number(timer) * 60000
}
