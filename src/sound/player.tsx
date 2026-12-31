import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  AudioLines,
  Headphones,
  Pause,
  Play,
  Square,
  Timer,
  Volume2,
  Waves,
  Music2,
  Moon,
  Orbit,
  Flame,
  Sunrise,
  SlidersHorizontal,
  ChevronDown,
  Zap,
  Target,
} from 'lucide-react'
import { Modal, Toggle } from '../shared'
import { clock, minutes, type Scene } from '../model'
import {
  ambience,
  deadline,
  focusKeys,
  focusTracks,
  hasAudio,
  isFocusTrack,
  mixName,
  music,
  otherTracks,
  motions,
  presets,
  pulses,
  type Mix,
} from './catalog'
import { SoundEngine } from './engine'
import './sound.css'

type State = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

export function useSound(
  mix: Mix,
  save: (next: Mix) => void,
  activityEnd: number,
  activityId: string,
  label?: { title: string; detail: string },
) {
  const [state, setState] = useState<State>('idle')
  const [until, setUntil] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const [sprint, setSprint] = useState(false)
  // A scene is a one-activity listen. Never write it into the saved sprint mix.
  const [sceneMix, setSceneMix] = useState<Mix | null>(null)
  const playingMix = sceneMix ?? mix
  const timer = sprint || sceneMix ? 'activity' : mix.timer
  const player = useRef<SoundEngine | null>(null)
  const previousId = useRef(activityId)
  const expectedMix = useRef(mix)
  const active = state === 'playing' || state === 'loading'
  const started = active || state === 'paused'
  function stop() {
    player.current?.dispose()
    player.current = null
    setSceneMix(null)
    setState('idle')
    setProblem('')
    setSprint(false)
    setUntil(null)
  }
  function play(
    next = playingMix,
    end = state === 'paused' || state === 'error' ? until : deadline(timer, activityEnd, Date.now()),
  ) {
    if (!hasAudio(next)) return
    if (end !== null && end <= Date.now()) {
      stop()
      return
    }
    setUntil(end)
    try {
      player.current ??= new SoundEngine((s, missing) => {
        if (s !== 'paused')
          setProblem(
            s === 'error'
              ? 'Audio unavailable.'
              : missing?.length
                ? missing.includes('music')
                  ? 'Music unavailable.'
                  : 'Ambience unavailable.'
                : '',
          )
        if (s === 'error') player.current = null
        setState(s)
      })
      void player.current.play(next, end)
    } catch {
      setProblem('Audio unavailable.')
      setState('error')
    }
  }
  function change(patch: Partial<Mix>) {
    const next = { ...mix, ...patch }
    if (patch.music && isFocusTrack(patch.music)) next.focusMusic = patch.music
    expectedMix.current = next
    save(next)
    if (sceneMix) {
      const updated = { ...sceneMix, volume: next.volume }
      setSceneMix(updated)
      player.current?.levels(updated)
      return
    }
    if (!started) {
      if (state === 'error') stop()
      return
    }
    if (!hasAudio(next)) {
      stop()
      return
    }
    if (patch.timer && next.timer !== timer) {
      setSprint(false)
      const end = deadline(next.timer, activityEnd, Date.now())
      setUntil(end)
      player.current?.schedule(end)
      if (active && state === 'loading') play(next, end)
    } else if (active && (mix.music !== next.music || mix.ambience !== next.ambience)) play(next, until)
    else player.current?.levels(next)
  }
  function playScene(scene: Exclude<Scene, 'summit'>) {
    const next = {
      ...mix,
      ...soundscapes[scene].mix,
      timer: 'activity' as const,
      pulse: 'off' as const,
      motion: 'off' as const,
    }
    setSceneMix(next)
    play(next, activityEnd)
  }
  function startSprint(end: number, enabled: boolean, start: number) {
    setSceneMix(null)
    if (enabled && hasAudio(mix)) {
      const next = { ...mix, withSprints: true }
      setSprint(true)
      expectedMix.current = next
      save(next)
      previousId.current = 'session-' + start
      play(next, end)
    } else {
      if (mix.withSprints) change({ withSprints: false })
      if (timer === 'activity') stop()
    }
  }
  useEffect(() => {
    // Another tab can replace the settings. Do not start its mix here.
    if (
      started &&
      (Object.keys(mix) as (keyof Mix)[]).some((key) => expectedMix.current[key] !== mix[key])
    )
      stop()
    expectedMix.current = mix
  }, [mix, started])
  useEffect(() => {
    if (previousId.current !== activityId) {
      if ((started || state === 'error') && timer === 'activity') stop()
      previousId.current = activityId
    } else if (started && timer === 'activity' && activityEnd !== until) {
      setUntil(activityEnd)
      player.current?.schedule(activityEnd)
    }
  }, [activityEnd, activityId, timer, started, until, state])
  useEffect(() => {
    if ((!started && state !== 'error') || until === null) return
    const check = () => {
      if (Date.now() >= until) stop()
      else player.current?.schedule(until)
    }
    const timer = window.setTimeout(stop, Math.max(0, until - Date.now()))
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [until, started, state])
  const handleMediaAction = useEffectEvent((action: MediaSessionAction) => {
    if (action === 'play' && state === 'paused') play()
    if (action === 'pause' && active) player.current?.pause()
    if (action === 'stop') stop()
  })
  useEffect(() => {
    if (!started || !navigator.mediaSession) return
    const session = navigator.mediaSession
    const supported: MediaSessionAction[] = []
    for (const action of ['play', 'pause', 'stop'] as const) {
      try {
        session.setActionHandler(action, () => handleMediaAction(action))
        supported.push(action)
      } catch {
        /* Browsers support different sets of actions. */
      }
    }
    return () => {
      for (const action of supported) session.setActionHandler(action, null)
      session.playbackState = 'none'
      session.metadata = null
    }
  }, [started])
  const title = mixName(playingMix)
  useEffect(() => {
    if (!started || !navigator.mediaSession) return
    // Activity labels require explicit consent on this installation.
    navigator.mediaSession.playbackState = active ? 'playing' : 'paused'
    if (typeof MediaMetadata !== 'undefined')
      navigator.mediaSession.metadata = new MediaMetadata({
        title: label?.title ?? title,
        artist: label?.detail ?? 'Daymark',
        artwork: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
      })
  }, [started, active, title, label?.title, label?.detail])
  useEffect(() => () => player.current?.dispose(), [])
  return {
    state,
    active,
    started,
    until,
    timer,
    problem: state === 'paused' ? '' : problem,
    sceneMix,
    playScene,
    retry: () => play(playingMix, until),
    stop,
    change,
    mix,
    startSprint,
    toggle: () => (active ? player.current?.pause() : play()),
  }
}
export type Mixer = ReturnType<typeof useSound>

export function SoundButton({ mixer, open }: { mixer: Mixer; open: () => void }) {
  return (
    <div className={'sound-button' + (mixer.started ? ' engaged' : '')}>
      <button onClick={open} aria-label="Focus sounds" title="Focus sounds">
        {mixer.active ? <AudioLines size={19} /> : <Headphones size={19} />}
        <span>Sounds</span>
      </button>
      {mixer.started && (
        <button aria-label={mixer.active ? 'Pause sound' : 'Resume sound'} onClick={mixer.toggle}>
          {mixer.active ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  )
}
function Level({ value, label, change }: { value: number; label: string; change: (v: number) => void }) {
  return (
    <div className="level">
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        value={value}
        style={{
          backgroundImage: `linear-gradient(to right, var(--green) ${value}%, #cbd6d1 ${value}%)`,
        }}
        aria-label={label}
        aria-valuetext={value + ' percent'}
        onChange={(e) => change(Number(e.target.value))}
      />
      <span>{value}%</span>
    </div>
  )
}
const modes = [
  ['Focus', Target],
  ['8D', Orbit],
  ['Rest', Moon],
  ['Active', Zap],
] as const
const focusIcons = { stillwater: Waves, daybreak: Sunrise, ember: Flame }
const timers = {
  activity: 'End with activity',
  '15': '15 minutes',
  '25': '25 minutes',
  '45': '45 minutes',
  '60': '60 minutes',
  unlimited: 'Until stopped',
}

function options(values: Record<string, string>) {
  return Object.entries(values).map(([id, name]) => (
    <option key={id} value={id}>
      {name}
    </option>
  ))
}
const soundscapes = {
  dawn: {
    name: 'Morning light',
    mix: { music: 'daybreak', ambience: 'pink', musicLevel: 65, ambienceLevel: 15 },
  },
  coast: {
    name: 'Afternoon shore',
    mix: { music: 'glass-tide', ambience: 'shore', musicLevel: 50, ambienceLevel: 55 },
  },
  sunset: {
    name: 'Last light',
    mix: { music: 'calm-1', ambience: 'swell', musicLevel: 55, ambienceLevel: 35 },
  },
  evening: {
    name: 'Night rain',
    mix: { music: 'sleep-2', ambience: 'rain', musicLevel: 45, ambienceLevel: 40 },
  },
} as const
export function SoundPanel({ mixer, scene, close }: { mixer: Mixer; scene: Scene; close: () => void }) {
  const { mix: m, change, state, active, started, until } = mixer
  const label = active ? 'Pause mix' : state === 'paused' ? 'Resume mix' : 'Play mix'
  const isBinaural = m.pulse.startsWith('ears')
  const musicOff = m.music === 'off'
  const ambienceOff = m.ambience === 'off'
  const spatial = m.motion !== 'off'
  const focus = isFocusTrack(m.music)
  const [customize, setCustomize] = useState(false)
  const selectedMode = modes.find(([name]) => {
    const preset = name === 'Focus' ? { ...presets.Focus, music: m.focusMusic } : presets[name]
    return (Object.keys(preset) as (keyof typeof preset)[]).every((key) => preset[key] === m[key])
  })?.[0]
  function chooseMusic(music: Mix['music']) {
    change({ music, musicLevel: m.musicLevel || 70 })
  }
  return (
    <Modal title="Focus sounds" close={close}>
      <div className="studio">
        {!mixer.sceneMix && (
          <div className="sound-presets">
            {modes.map(([name, Icon]) => {
              const preset = name === 'Focus' ? { ...presets.Focus, music: m.focusMusic } : presets[name]
              return (
                <button key={name} onClick={() => change(preset)} aria-pressed={selectedMode === name}>
                  <Icon size={16} />
                  {name}
                </button>
              )
            })}
          </div>
        )}
        <div className={'record' + (spatial && !mixer.sceneMix ? ' spatial' : '')}>
          <button
            className="listen"
            aria-label={label}
            onClick={mixer.toggle}
            disabled={!hasAudio(mixer.sceneMix ?? m)}
          >
            {active ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
          </button>
          <div aria-live="polite">
            {spatial && !mixer.sceneMix && (
              <small className="spatial-label">
                <Headphones size={13} /> {selectedMode === '8D' ? '8D' : 'Custom 8D'} · Headphones
              </small>
            )}
            <strong>{mixName(mixer.sceneMix ?? m)}</strong>
            <small>
              {state === 'loading'
                ? 'Loading audio…'
                : state === 'error'
                  ? 'Audio unavailable'
                  : state === 'paused'
                    ? 'Paused'
                    : active
                      ? until
                        ? 'Playing until ' + clock(minutes(new Date(until)))
                        : 'Playing on repeat'
                      : hasAudio(m)
                        ? 'Tap play to listen'
                        : 'Choose a sound'}
            </small>
          </div>
          {started && (
            <button className="icon-btn glass" onClick={mixer.stop} aria-label="Stop mix">
              <Square size={14} fill="currentColor" />
            </button>
          )}
        </div>
        {mixer.problem && (
          <div className="row sound-warning">
            <span role="alert">{mixer.problem}</span>
            <button className="text-button" onClick={mixer.retry}>
              Retry audio
            </button>
          </div>
        )}
        <div className="level-row">
          <Volume2 size={19} />
          <Level label="Master volume" value={m.volume} change={(volume) => change({ volume })} />
        </div>
        {mixer.sceneMix ? (
          <div className="stack">
            <p>Playing for this activity only. Your saved mix is unchanged.</p>
            <button className="outline" onClick={mixer.stop}>
              Return to my mix
            </button>
          </div>
        ) : (
          <>
            {scene !== 'summit' && !started && (
              <button className="play-scene" onClick={() => mixer.playScene(scene)}>
                <Play size={16} fill="currentColor" />
                <span>
                  {soundscapes[scene].name}
                  <small>
                    {music[soundscapes[scene].mix.music].split(' · ')[0]} +{' '}
                    {ambience[soundscapes[scene].mix.ambience].toLowerCase()} · This activity only
                  </small>
                </span>
              </button>
            )}
            {focus && (
              <div className="focus-tracks" role="group" aria-label="Focus tracks">
                {focusKeys.map((id) => {
                  const [title, description] = focusTracks[id].split(' · ')
                  const Icon = focusIcons[id]
                  return (
                    <button
                      type="button"
                      key={id}
                      className={id}
                      aria-pressed={m.music === id}
                      onClick={() => chooseMusic(id)}
                    >
                      <Icon size={20} aria-hidden="true" />
                      <strong>{title}</strong>
                      <small>{description}</small>
                    </button>
                  )
                })}
              </div>
            )}
            <button
              className="customize-mix"
              aria-expanded={customize}
              aria-controls="mix-settings"
              onClick={() => setCustomize(!customize)}
            >
              <SlidersHorizontal size={17} />
              All music &amp; sound settings
              <ChevronDown size={17} />
            </button>
            <div id="mix-settings" hidden={!customize}>
              <div className="sound-layer">
                <label>
                  <Music2 size={17} />
                  Music
                  <select value={m.music} onChange={(e) => chooseMusic(e.target.value as Mix['music'])}>
                    <option value="off">{music.off}</option>
                    <optgroup label="Focus">{options(focusTracks)}</optgroup>
                    <optgroup label="More music">{options(otherTracks)}</optgroup>
                  </select>
                </label>
                {!musicOff && (
                  <Level
                    label="Music volume"
                    value={m.musicLevel}
                    change={(musicLevel) => change({ musicLevel })}
                  />
                )}
              </div>
              <div className="sound-layer">
                <label>
                  <Waves size={17} />
                  Ambience
                  <select
                    value={m.ambience}
                    onChange={(e) =>
                      change({
                        ambience: e.target.value as Mix['ambience'],
                        ambienceLevel: m.ambienceLevel || 45,
                      })
                    }
                  >
                    {options(ambience)}
                  </select>
                </label>
                {!ambienceOff && (
                  <Level
                    label="Ambience volume"
                    value={m.ambienceLevel}
                    change={(ambienceLevel) => change({ ambienceLevel })}
                  />
                )}
              </div>
              <div className="sound-layer">
                <label>
                  <Orbit size={17} />
                  8D motion
                  <select
                    value={m.motion}
                    onChange={(e) => change({ motion: e.target.value as Mix['motion'] })}
                  >
                    {options(motions)}
                  </select>
                </label>
                {spatial && musicOff && ambienceOff && (
                  <small>Choose music or ambience to hear motion. Binaural tones stay fixed.</small>
                )}
              </div>
              <div className="sound-layer">
                <label>
                  <AudioLines size={17} />
                  Pulse
                  <select
                    value={m.pulse}
                    onChange={(e) => change({ pulse: e.target.value as Mix['pulse'] })}
                  >
                    {options(pulses)}
                  </select>
                </label>
                {m.pulse !== 'off' && (
                  <small>
                    {isBinaural
                      ? 'Stereo headphones needed. A different quiet tone goes to each ear.'
                      : musicOff && ambienceOff
                        ? 'Choose music or ambience for the pulse to shape.'
                        : 'Adds a gentle rhythm to the volume of your mix.'}
                  </small>
                )}
              </div>
            </div>
            <div className="sound-layer">
              <label>
                <Timer size={17} />
                Timer
                <select
                  value={mixer.timer}
                  onChange={(e) => change({ timer: e.target.value as Mix['timer'] })}
                >
                  {options(timers)}
                </select>
              </label>
            </div>
            <Toggle
              label="Play with quick focus sprints"
              checked={m.withSprints}
              change={(withSprints) => change({ withSprints })}
            />
            <details>
              <summary>About 8D and frequencies</summary>
              <p>
                8D moves your mix around you in stereo headphones. The time is one full circle. For a
                subtle effect try Gentle with Glass Tide. Turn motion off if it takes your attention
                away. Binaural tones stay separate in each ear.
              </p>
              <p>
                Hz measures cycles per second. Pulses vary the volume. Binaural settings play two tones
                whose pitches differ by the selected rate. A study found a benefit from 16 Hz modulation
                for some listeners on one attention task. Results vary, and no setting reliably puts your
                brain into a specific state.
              </p>
              <p>
                Start quietly. Compare a short task with and without sound. Leave pulse off if it’s
                distracting. Audio can pause when iPhone suspends Daymark.
              </p>
            </details>
          </>
        )}
      </div>
    </Modal>
  )
}
