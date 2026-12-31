# Choosing sound for focus, rest and movement

The simplest starting point is **Focus → Play**. Decide on a single task before you press play. Put the phone out of reach. If the music keeps drawing your attention, try **No music** with low pink noise, or work in silence. Leave the pulse off for the first session.

This is a targeted review of research on attention, recovery and exercise. It prioritizes systematic reviews, then experiments that tested a relevant sound against another condition. The studies measured different things. Faster reactions, lower self-reported stress and a change in EEG power cannot substitute for one another. The evidence does not establish a universal frequency that reliably produces a particular mental state. Daymark has no EEG input and makes no diagnosis or treatment recommendation.

## What to try

| Goal | Start here | One simple adjustment |
| --- | --- | --- |
| Start writing or coding | **Focus** starts with Stillwater, a quiet keyboard track, and low brown noise. | Tap Daybreak for felt piano or Ember for a more pronounced beat. |
| Try an immersive rhythm | **8D** combines Night Train with a slow wash of sound in stereo headphones. | Try Glass Tide with Gentle motion for a softer, drumless session. |
| Read something difficult | Try silence first. If speech nearby is distracting, use **No music** and one steady background sound. | Choose brown for more bass, pink for a middle ground or white for more high-frequency detail. |
| Rest between sprints | **Rest** combines Horizon and shore waves. Set 15 minutes. | Turn off music and try rain or the sound of footsteps on a shingle beach. |
| Get moving | **Active** plays Momentum, a regular minimal techno beat. | For a slower beat try Afterhours. Leave headphones off when you need to hear traffic. |

All presets start with **Pulse off**. Tap a preset to return to its original balance. The master level stays where you put it. **Timer → End with activity** follows the current block. A fixed timer counts wall time from selection or playback, including pauses. **Play with quick focus sprints** ties playback to a sprint you start yourself. Audio fades during the final six seconds of a normal timed session. Reloading never starts playback.

## What 8D changes

8D is a stereo headphone effect. The [spatial mixer](../src/sound/spatial.ts) moves a virtual source around the listener. It uses [Web Audio’s HRTF panner](https://developer.mozilla.org/en-US/docs/Web/API/PannerNode/panningModel) to simulate how sound reaches each ear from different directions. It blends the moving signal with the original stereo field. The path is fixed relative to the headphones, with no head tracking. The sense of space varies by listener.

- **Gentle** takes 30 seconds per circle and keeps more sound in the center.
- **Orbit** takes 15 seconds per circle. This is the 8D preset.
- **Fast** takes 8 seconds per circle and has the strongest motion.

The effect works on all twelve music tracks and all eight background choices. **Slow waves** is a synthesized wash of low and bright noise that swells every ten seconds. **Waves on the shore** is a field recording. Optional binaural tones bypass the moving source to keep their ear separation intact. A rotation speed is independent of the pulse frequency, and the attention studies below do not test 8D. Switch motion off if it pulls your attention away from the task.

## What the evidence supports

### Staying with a task

- A [2024 meta-analysis of white and pink noise](https://pubmed.ncbi.nlm.nih.gov/38428577/) pooled 13 studies of 335 children and college-age participants with ADHD or elevated symptoms. The average change on task measures was small and positive (Hedges' g = 0.249, 95% CI 0.135 to 0.363). For comparison groups without ADHD, performance declined on average (g = −0.212). The review found no brown-noise studies. Generalization to an adult working all morning is uncertain. Brown noise and the airplane recording are available for their sound and your preference.
- A [controlled comparison of music with and without words](https://pubmed.ncbi.nlm.nih.gov/37152835/) found worse recall and reading comprehension with lyrics. The tested instrumental track had no clear advantage over silence. A [systematic review of background music and cognitive performance](https://journals.sagepub.com/doi/full/10.1177/20592043221134392) also highlights differences by task and listener. The catalog therefore uses instrumentals, and either layer can be switched off.
- In [Woods and colleagues’ 2024 study](https://pubmed.ncbi.nlm.nih.gov/39443657/), the researchers added rhythmic changes in volume to background music. They found differences in sustained attention, including a benefit from beta-range modulation in people reporting more attention difficulties. The [rate and depth experiments](https://pmc.ncbi.nlm.nih.gov/articles/PMC11499863/) examined 8, 16 and 32 Hz and varied the modulation strength. Timing and strength mattered. Two authors listed Brain.fm affiliations. The work justifies an optional 16 Hz comparison. Daymark uses different music and gentler whole-mix modulation, so the results cannot be assumed to carry over.

### Two distinct ways to hear a beat

| Setting | What reaches the listener | How to use it |
| --- | --- | --- |
| 8, 16 or 32 Hz pulse | A smooth change in the volume of both sound layers, 8, 16 or 32 times per second. The gain varies from 0.76 to 1.00. | Speakers or headphones. Select music or ambience first. |
| 6 Hz binaural | 197 Hz left and 203 Hz right. | Separate left and right headphone channels required. |
| 10 Hz binaural | 195 Hz left and 205 Hz right. | Disable mono playback to keep the tones separate. |
| 16 Hz binaural | 192 Hz left and 208 Hz right. | Can play by itself with both other layers off. |

A track at 120 beats per minute has two musical beats per second. The pulse setting controls a separate change in volume. A binaural setting specifies the pitch difference between the two ears. A matching number in a brain recording does not establish that the listener will feel focused, rested or alert.

An [earlier meta-analysis of 22 binaural-beat studies](https://pubmed.ncbi.nlm.nih.gov/30073406/) found positive outcomes across several measures. A [more specific test of sustained attention](https://pubmed.ncbi.nlm.nih.gov/33978805/) combined two experiments and found evidence against a sustained-attention benefit of beta-frequency binaural stimulation. A [2023 systematic review of EEG findings](https://pubmed.ncbi.nlm.nih.gov/37205669/) found five studies consistent with entrainment, eight inconsistent and one mixed. Experimental methods varied substantially. These findings are why Daymark makes the tones optional and avoids assigning them a promised effect.

### Recovery and energy

A [review of natural sounds and stress](https://pubmed.ncbi.nlm.nih.gov/39285764/) found some favorable physiological measures compared with quiet, with inconsistent findings across outcomes. A [broader synthesis](https://pubmed.ncbi.nlm.nih.gov/33753555/) also found evidence for benefits from natural sounds including water. These results support trying the shore recording during a break. They do not predict how this specific loop will affect sleep.

A [meta-analysis of 14 experiments with 706 people](https://pubmed.ncbi.nlm.nih.gov/35714120/) found no statistically clear overall improvement in recovery from acute stress after listening to music. That makes shore alone or quiet reasonable choices alongside the strings and piano.

For movement, a [meta-analysis of 139 exercise and sport studies](https://pubmed.ncbi.nlm.nih.gov/31804098/) found exercise performance benefits, with larger effects for faster music. This informed the more rhythmic Active preset. The exercise finding does not establish an ideal tempo for reading or desk work.

## A low-effort personal comparison

Pick one repeatable 25-minute task, such as drafting a page before checking messages. Try four similar mornings in this order.

1. Work in silence.
2. Use Focus with the pulse off.
3. Repeat the same Focus setting.
4. Work in silence again.

At the end, mark on paper whether you started within two minutes, finished the task and avoided picking up your phone. Keep whichever setting made the task easier with less fiddling. If you want to compare the 16 Hz pulse, repeat the same pattern with one unchanged mix, alternating pulse off, on, on, off. Four sessions are a personal preference check. Sleep, task difficulty, expectations and order still affect the result.

Start with low device volume. Take quiet breaks and stop if a sound feels unpleasant. A mixer percentage cannot tell you the sound pressure at your ear. [WHO safe listening advice](https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening) explains the relationship between volume and duration.

## Implementation and credits

The [player](../src/sound/player.tsx) saves the mix in the same local backup as the planner. The [audio engine](../src/sound/engine.ts) creates sound only after a tap, crossfades changes, and schedules the timed fade on the audio clock. It generates stereo white, pink and brown noise locally. The pink filter follows Paul Kellet’s approximation. A high-pass filter limits very low rumble and a compressor reduces large peaks. These do not calibrate listening levels.

The production service worker installs the planner first. It saves each recording under a separate versioned key so changes to one file leave the others available offline. The first complete download takes about 30 MiB for the audio. Selecting a missing recording while online retries it. The generated noises and spatial effect can still play offline if only the planner was cached.

Where supported, Daymark requests an [audio playback session](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type), which may pause other music. It registers [play, pause and stop actions](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setActionHandler) and shares only the sound title and Daymark branding with media controls. A browser can interrupt Web Audio when the screen locks or the app moves to the background. See [MDN on interrupted audio contexts](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state).

- **Stillwater** and **Airplane cabin** were newly generated for Daymark with OpenAI Sound. The first is a 96-second instrumental, the second a 38-second cabin soundscape.
- **Daybreak** (2:08) and **Ember** (2:00) are original instrumentals generated for Daymark with OpenAI Sound. Both match Stillwater’s integrated loudness of −24.5 LUFS in the app.
- **Night Train** (2 minutes) and **Glass Tide** (1 minute 48 seconds) were generated for Daymark with OpenAI Sound. Night Train uses a steady synth bass and muted drums. Glass Tide pairs mallet tones with slow chords. The app adds motion during playback so the same files work with or without 8D.
- **Focus I, II and III, Horizon, Dusk, Afterhours and Momentum** are from your InZone library. Its catalog identifies Focus 1–3, Calm 1, Sleep 2, Afterhours 2 and Minimal as Artlist AI tracks made with Lyria 3 Pro. This project uses local copies. Before public distribution, check the [AI music usage terms](https://help.artlist.io/hc/en-us/articles/34822249510301-Artlist-AI-Tools-AI-Music-FAQs) for the account that created these tracks. The [InZone software license](../public/InZone-LICENSE.txt) is included separately.
- InZone catalogs these three field recordings as public domain. The shore is [On a pebble beach by earthcalling](https://commons.wikimedia.org/wiki/File:On_a_pebble_beach.ogg). Footsteps come from [Walking on Shingle, Thorpeness, Suffolk by david.j.pitt](https://archive.org/details/aporee_53891_61612). The rain is [Rain against the window by cori](https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg).
- The sixteen in-app recordings are stereo 44.1 kHz MP3s. Their integrated loudness was matched to approximately −24.5 LUFS. The app blends loop boundaries during decoding and plays only the selected layers. No streaming account, microphone or third-party audio request is needed.
